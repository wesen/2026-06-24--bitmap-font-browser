# Bitmap Font Browser — build & dev tasks
.DEFAULT_GOAL := help
.PHONY: help run build build-web test test-go test-web fmt assets manifest dev-web

BIN := bfb
WEB := web

help: ## List targets
	@grep -E '^[a-zA-Z0-9_-]+:.*## ' $(MAKEFILE_LIST) | sort | \
		awk -F':.*## ' '{printf "  \033[36m%-12s\033[0m %s\n", $$1, $$2}'

run: ## Run the Go server (serves embedded/placeholder SPA + /api/fonts)
	go run ./cmd/server $(ARGS)

build-web: ## Build the Vite SPA into the embed dir (internal/spa/dist)
	cd $(WEB) && pnpm install && pnpm build
	rm -rf internal/spa/dist
	cp -R $(WEB)/dist internal/spa/dist

build: build-web ## Build the single self-contained binary (embeds the SPA)
	go build -o $(BIN) ./cmd/server

dev-web: ## Run the Vite dev server (proxies /api + /assets to :8080)
	cd $(WEB) && pnpm install && pnpm dev

test: test-go ## Run all tests (Go; web tests when present)
	@if [ -f $(WEB)/package.json ]; then $(MAKE) test-web; fi

test-go: ## Run Go tests
	go test ./... -count=1

test-web: ## Run web unit tests (Vitest)
	cd $(WEB) && pnpm test --run

fmt: ## Format Go code
	gofmt -w ./cmd ./internal

render-sample: ## Offline-render text in a font to PNG via the portable core (ARGS="<sheet.png> '<text>' <out.png> [zoom]")
	cd $(WEB) && pnpm exec esbuild tools/render-sample.mts --bundle --platform=node --format=esm --outfile=/tmp/bfb-render-sample.mjs
	cd $(WEB) && node /tmp/bfb-render-sample.mjs $(ARGS)

analyze-fonts: ## Vision-analyze fonts -> overrides.json + report (ARGS="NAME ...")
	cd $(WEB) && pnpm exec esbuild tools/analyze-fonts.mts --bundle --platform=node --format=esm --outfile=/tmp/analyze-fonts.mjs
	cd $(WEB) && node /tmp/analyze-fonts.mjs $(ARGS)

manifest: ## Regenerate assets/fonts/manifest.json
	python3 ttmp/2026/06/24/BITMAP-FONT-BROWSER--*/scripts/02-build-manifest.py

assets: ## Re-download font sheets into assets/fonts/
	bash ttmp/2026/06/24/BITMAP-FONT-BROWSER--*/scripts/01-download-fonts.sh
