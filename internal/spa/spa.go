// Package spa embeds the built single-page application (Vite/React output).
//
// The production build (`make build-web`) writes the compiled SPA into
// internal/spa/dist/, which is embedded here so `go build` yields a single
// self-contained binary. A placeholder dist/index.html is committed so the
// embed directive (and therefore the build) succeeds even before the web app
// has been built — handy in dev, where the real UI is served by the Vite dev
// server proxying to the Go API.
package spa

import "embed"

//go:embed all:dist
var FS embed.FS
