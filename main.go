package main

import (
	"crypto/sha256"
	_ "embed"
	"fmt"
	"os"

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
	file := filepath.Join(dir, fmt.Sprintf("Rail-%x.html", sha256.Sum256(app)))
	if e = os.WriteFile(file, app, 0600); e != nil {
		return e
	}
	path, err := syscall.UTF16PtrFromString(file)
	if err != nil {
		return err
	}
	result, _, _ := syscall.NewLazyDLL("shell32.dll").NewProc("ShellExecuteW").Call(0, 0, uintptr(unsafe.Pointer(path)), 0, 0, 1)
	if result <= 32 {
		return fmt.Errorf("HTML 파일을 기본 브라우저에서 열지 못했습니다 (%d). %s", result, file)
	}
	return nil
}
func main() {
	if e := launch(); e != nil {
		msg, _ := syscall.UTF16PtrFromString(e.Error())
		syscall.NewLazyDLL("user32.dll").NewProc("MessageBoxW").Call(0, uintptr(unsafe.Pointer(msg)), 0, 16)
	}
}
