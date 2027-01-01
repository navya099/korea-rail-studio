package main

import (
	"crypto/rand"
	_ "embed"
	"fmt"
	"net"
	"net/http"
	"os"
	"time"

	"path/filepath"
	"syscall"
	"unsafe"
)

//go:embed Rail.html
var app []byte

func launch() error {
	cache, e := os.UserCacheDir()
	if e != nil {
		return e
	}
	dir := filepath.Join(cache, "KoreaRailStudio")
	if e = os.MkdirAll(dir, 0700); e != nil {
		return e
	}
	listener, err := net.Listen("tcp4", "127.0.0.1:0")
	if err != nil {
		return err
	}
	defer listener.Close()
	prefix := "/" + rand.Text() + "/"
	host := listener.Addr().String()
	handler := newAtlas(app, host, prefix, filepath.Join(dir, "VWorldCache"), &http.Client{
		Timeout:       13 * time.Second,
		CheckRedirect: func(_ *http.Request, _ []*http.Request) error { return http.ErrUseLastResponse },
	})
	server := &http.Server{Handler: handler, ReadHeaderTimeout: 5 * time.Second, IdleTimeout: 60 * time.Second}
	go func() {
		for range time.Tick(time.Minute) {
			if time.Now().Unix()-handler.last.Load() > 900 {
				server.Close()
				return
			}
		}
	}()
	path, err := syscall.UTF16PtrFromString("http://" + host + prefix)
	if err != nil {
		return err
	}
	result, _, _ := syscall.NewLazyDLL("shell32.dll").NewProc("ShellExecuteW").Call(0, 0, uintptr(unsafe.Pointer(path)), 0, 0, 1)
	if result <= 32 {
		return fmt.Errorf("기본 브라우저에서 실행할 수 없습니다 (%d).", result)
	}
	if err = server.Serve(listener); err != http.ErrServerClosed {
		return err
	}
	return nil
}
func main() {
	if e := launch(); e != nil {
		msg, _ := syscall.UTF16PtrFromString(e.Error())
		syscall.NewLazyDLL("user32.dll").NewProc("MessageBoxW").Call(0, uintptr(unsafe.Pointer(msg)), 0, 16)
	}
}
