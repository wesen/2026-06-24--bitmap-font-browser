// Command server is the Bitmap Font Browser backend: a thin net/http server
// (standard library only, no third-party router) that serves the font sheet
// assets, the generated manifest, and the embedded SPA.
//
// Routes:
//
//	GET /assets/fonts/{file}  static font sheet PNGs (+ manifest.json)
//	GET /api/fonts            the font catalog (assets/fonts/manifest.json)
//	GET /                     the embedded single-page app (with SPA fallback)
//
// Flags:
//
//	-addr        listen address (default ":8080")
//	-assets      assets directory (default "assets")
//	-web-dist    optional on-disk dir to serve instead of the embedded SPA (dev)
package main

import (
	"flag"
	"io/fs"
	"log"
	"net/http"
	"os"
	"path"
	"path/filepath"
	"strings"

	"github.com/wesen/bitmap-font-browser/internal/manifest"
	"github.com/wesen/bitmap-font-browser/internal/spa"
)

func main() {
	addr := flag.String("addr", ":8080", "listen address")
	assetsDir := flag.String("assets", "assets", "assets directory (contains fonts/)")
	webDist := flag.String("web-dist", "", "serve SPA from this on-disk dir instead of the embedded build (dev)")
	flag.Parse()

	manifestPath := filepath.Join(*assetsDir, "fonts", "manifest.json")
	if m, err := manifest.Load(manifestPath); err != nil {
		log.Printf("warning: manifest not loaded (%v) — /api/fonts will 404 until assets are present", err)
	} else {
		log.Printf("loaded manifest: %d fonts from %s", m.Count, manifestPath)
	}

	mux := http.NewServeMux()

	// Static font sheets (PNGs + manifest.json) under /assets/fonts/.
	fontsDir := filepath.Join(*assetsDir, "fonts")
	mux.Handle("GET /assets/fonts/", http.StripPrefix("/assets/fonts/",
		http.FileServer(http.Dir(fontsDir))))

	// Manifest API: serve the JSON file directly with the right content type.
	mux.HandleFunc("GET /api/fonts", func(w http.ResponseWriter, r *http.Request) {
		serveFile(w, r, manifestPath, "application/json")
	})

	// SPA: embedded build, or an on-disk dir in dev (-web-dist).
	spaFS, err := spaFileSystem(*webDist)
	if err != nil {
		log.Fatalf("spa: %v", err)
	}
	mux.Handle("GET /", spaHandler(spaFS))

	log.Printf("bitmap-font-browser listening on %s (assets=%s)", *addr, *assetsDir)
	log.Fatal(http.ListenAndServe(*addr, mux))
}

// spaFileSystem returns the SPA's filesystem: the on-disk dir when webDist is
// set, otherwise the embedded dist/ tree.
func spaFileSystem(webDist string) (fs.FS, error) {
	if webDist != "" {
		return os.DirFS(webDist), nil
	}
	return fs.Sub(spa.FS, "dist")
}

// spaHandler serves static files from fsys and falls back to index.html for any
// path that does not resolve to a file (single-page-app client routing).
func spaHandler(fsys fs.FS) http.Handler {
	fileServer := http.FileServer(http.FS(fsys))
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		clean := strings.TrimPrefix(path.Clean(r.URL.Path), "/")
		if clean == "" {
			serveIndex(w, r, fsys)
			return
		}
		if f, err := fsys.Open(clean); err == nil {
			_ = f.Close()
			fileServer.ServeHTTP(w, r)
			return
		}
		serveIndex(w, r, fsys)
	})
}

func serveIndex(w http.ResponseWriter, r *http.Request, fsys fs.FS) {
	data, err := fs.ReadFile(fsys, "index.html")
	if err != nil {
		http.Error(w, "SPA not built", http.StatusNotFound)
		return
	}
	w.Header().Set("Content-Type", "text/html; charset=utf-8")
	_, _ = w.Write(data)
}

func serveFile(w http.ResponseWriter, r *http.Request, path, contentType string) {
	data, err := os.ReadFile(path)
	if err != nil {
		http.Error(w, "not found: "+filepath.Base(path), http.StatusNotFound)
		return
	}
	w.Header().Set("Content-Type", contentType)
	w.Header().Set("Cache-Control", "no-cache")
	_, _ = w.Write(data)
}
