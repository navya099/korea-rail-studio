package main

import (
	"bytes"
	"fmt"
	"image"
	_ "image/jpeg"
	_ "image/png"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"regexp"
	"strconv"
	"strings"
	"sync/atomic"
	"time"
)

type atlasServer struct {
	page               []byte
	host, prefix, root string
	client             *http.Client
	last               atomic.Int64
	slots              chan struct{}
}

func newAtlas(page []byte, host, prefix, root string, client *http.Client) *atlasServer {
	a := &atlasServer{page: page, host: host, prefix: prefix, root: root, client: client, slots: make(chan struct{}, 4)}
	a.last.Store(time.Now().Unix())
	return a
}

var tilePath = regexp.MustCompile(`^tiles/(Satellite|Base)/(1[2-9])/([0-9]{1,6})/([0-9]{1,6})$`)

const maxTile = 1 << 20

func validTile(b []byte, kind string) bool {
	if len(b) > maxTile {
		return false
	}
	c, f, err := image.DecodeConfig(bytes.NewReader(b))
	if err != nil || c.Width != 256 || c.Height != 256 || f != kind {
		return false
	}
	_, _, err = image.Decode(bytes.NewReader(b))
	return err == nil
}
func lifespan(h http.Header, now time.Time) time.Duration {
	ttl := 7 * 24 * time.Hour
	for _, v := range strings.Split(strings.ToLower(strings.Join(h.Values("Cache-Control"), ",")), ",") {
		k, v, _ := strings.Cut(strings.TrimSpace(v), "=")
		switch k {
		case "no-store", "no-cache":
			return 0
		case "max-age":
			seconds, err := strconv.ParseInt(strings.Trim(v, " \""), 10, 32)
			if err != nil || seconds <= 0 {
				return 0
			}
			age, _ := strconv.ParseInt(h.Get("Age"), 10, 32)
			ttl = min(ttl, time.Duration(seconds-max(age, 0))*time.Second)
		}
	}
	if s := h.Get("Expires"); s != "" {
		ex, err := http.ParseTime(s)
		if err != nil {
			return 0
		}
		ttl = min(ttl, ex.Sub(now))
	}
	return ttl
}

// Each file is a normal XYZ image. The sibling timestamp is its freshness
// deadline. Missing or malformed entries are cache misses, never fatal.
func persist(name string, data []byte, expiry time.Time) error {
	dir := filepath.Dir(name)
	if err := os.MkdirAll(dir, 0700); err != nil {
		return err
	}
	f, err := os.CreateTemp(dir, ".tile-*")
	if err != nil {
		return err
	}
	defer os.Remove(f.Name())
	_, err = f.Write(data)
	closeErr := f.Close()
	if err != nil {
		return err
	}
	if closeErr != nil {
		return closeErr
	}
	if err = os.Rename(f.Name(), name); err != nil {
		return err
	}
	return os.WriteFile(name+".until", []byte(strconv.FormatInt(expiry.Unix(), 10)), 0600)
}
func (a *atlasServer) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	if r.Method != "GET" || r.Host != a.host || !strings.HasPrefix(r.URL.Path, a.prefix) || r.Header.Get("Sec-Fetch-Site") == "cross-site" {
		http.NotFound(w, r)
		return
	}
	a.last.Store(time.Now().Unix())
	w.Header().Set("Referrer-Policy", "no-referrer")
	w.Header().Set("Cache-Control", "no-store")
	w.Header().Set("X-Content-Type-Options", "nosniff")
	path := strings.TrimPrefix(r.URL.Path, a.prefix)
	if path == "" {
		w.Header().Set("Content-Type", "text/html; charset=utf-8")
		w.Write(a.page)
		return
	}
	if path == "alive" {
		w.WriteHeader(http.StatusNoContent)
		return
	}
	m := tilePath.FindStringSubmatch(path)
	if m == nil {
		http.NotFound(w, r)
		return
	}
	z, _ := strconv.Atoi(m[2])
	x, _ := strconv.Atoi(m[3])
	y, _ := strconv.Atoi(m[4])
	if x >= 1<<z || y >= 1<<z {
		http.NotFound(w, r)
		return
	}
	select {
	case a.slots <- struct{}{}:
		defer func() { <-a.slots }()
	default:
		http.Error(w, "busy", 429)
		return
	}
	kind := "jpeg"
	if m[1] == "Base" {
		kind = "png"
	}
	name := filepath.Join(a.root, m[1], m[2], m[3], m[4]+"."+kind)
	send := func(data []byte, state string) {
		w.Header().Set("Content-Type", "image/"+kind)
		w.Header().Set("X-Tile-Cache", state)
		w.Write(data)
	}
	if expiry, err := os.ReadFile(name + ".until"); err == nil {
		t, _ := strconv.ParseInt(string(expiry), 10, 64)
		if t > time.Now().Unix() {
			if info, err := os.Stat(name); err == nil && info.Size() <= maxTile {
				if buf, err := os.ReadFile(name); err == nil && validTile(buf, kind) {
					send(buf, "hit")
					return
				}
			}
		}
	}
	if r.URL.Query().Get("cache") == "only" {
		w.WriteHeader(http.StatusNoContent)
		return
	}
	url := fmt.Sprintf("https://xdworld.vworld.kr/2d/%s/service/%d/%d/%d.%s", m[1], z, x, y, kind)
	req, _ := http.NewRequestWithContext(r.Context(), "GET", url, nil)
	req.Header.Set("User-Agent", "KoreaRailStudio/0.28")
	resp, err := a.client.Do(req)
	if err != nil {
		http.Error(w, "VWorld unavailable", 502)
		return
	}
	defer resp.Body.Close()
	if resp.StatusCode != 200 {
		http.Error(w, "VWorld unavailable", 502)
		return
	}
	data, err := io.ReadAll(io.LimitReader(resp.Body, maxTile+1))
	if err != nil || !validTile(data, kind) {
		http.Error(w, "invalid image", 502)
		return
	}
	state := "transient"
	now := time.Now()
	if ttl := lifespan(resp.Header, now); ttl > 0 {
		if persist(name, data, now.Add(ttl)) == nil {
			state = "saved"
		} else {
			state = "write-error"
		}
	}
	send(data, state)
}
