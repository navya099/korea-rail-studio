package main

import (
	"bytes"
	"image"
	"image/jpeg"
	"io"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"testing"
	"time"
)

type localTransport func(*http.Request) (*http.Response, error)

func (f localTransport) RoundTrip(r *http.Request) (*http.Response, error) { return f(r) }

func TestCache(t *testing.T) {
	root := t.TempDir()
	var img bytes.Buffer
	if err := jpeg.Encode(&img, image.NewRGBA(image.Rect(0, 0, 256, 256)), nil); err != nil {
		t.Fatal(err)
	}
	calls := 0
	client := &http.Client{Transport: localTransport(func(r *http.Request) (*http.Response, error) {
		calls++
		if r.URL.Host != "xdworld.vworld.kr" {
			t.Fatal("unexpected destination")
		}
		h := http.Header{}
		if r.URL.Path == "/2d/Satellite/service/18/1/1.jpeg" {
			h.Set("Cache-Control", "no-store")
		}
		return &http.Response{StatusCode: 200, Header: h, Body: io.NopCloser(bytes.NewReader(img.Bytes()))}, nil
	})}
	get := func(path string, status int, want string) {
		server := newAtlas(nil, "127.0.0.1:1234", "/test/", root, client)
		res := httptest.NewRecorder()
		server.ServeHTTP(res, httptest.NewRequest("GET", "http://127.0.0.1:1234/test/tiles/"+path, nil))
		if res.Code != status || res.Header().Get("X-Tile-Cache") != want {
			t.Fatalf("%s %d %s", path, res.Code, res.Header())
		}
	}
	tile := "Satellite/18/225049/103688"
	get(tile+"?cache=only", 204, "")
	get(tile, 200, "saved")
	get(tile+"?cache=only", 200, "hit")
	get(tile, 200, "hit")
	if calls != 1 {
		t.Fatal("duplicate download")
	}
	path := filepath.Join(root, tile+".jpeg")
	os.WriteFile(path, []byte("bad"), 0600)
	get(tile, 200, "saved")
	os.WriteFile(path+".until", []byte("1"), 0600)
	get(tile, 200, "saved")
	get("Satellite/18/1/1", 200, "transient")
	if _, err := os.Stat(filepath.Join(root, "Satellite/18/1/1.jpeg")); !os.IsNotExist(err) {
		t.Fatal("no-store cached")
	}
	get("Satellite/18/999999/1", 404, "")
	get("Base/18/1/1", 502, "")
	get("Satellite/../test", 404, "")
	if lifespan(http.Header{"Cache-Control": []string{"max-age=123"}, "Age": []string{"23"}}, time.Now()) != 100*time.Second {
		t.Fatal("age")
	}
}
