// Package manifest mirrors the JSON catalog produced by the asset pipeline
// (ttmp/.../scripts/02-build-manifest.py) at assets/fonts/manifest.json.
//
// The server only needs to read and re-serve the manifest, but parsing it lets
// us validate it on startup (count > 0, every entry has positive dimensions)
// and exposes typed access for future endpoints.
package manifest

import (
	"encoding/json"
	"fmt"
	"os"
)

// FontDescriptor is one sheet's catalog entry. Pointer fields are nil when the
// slicing heuristic could not resolve a cell size ("cellSource":"unknown").
type FontDescriptor struct {
	Path       string `json:"path"`
	Name       string `json:"name"`
	Pack       string `json:"pack"`
	Width      int    `json:"width"`
	Height     int    `json:"height"`
	BitDepth   int    `json:"bitDepth"`
	ColorType  string `json:"colorType"`
	CellW      *int   `json:"cellW"`
	CellH      *int   `json:"cellH"`
	CellSource string `json:"cellSource"`
	Columns    *int   `json:"columns"`
	Rows       *int   `json:"rows"`
	GlyphCount *int   `json:"glyphCount"`
	FirstCP    int    `json:"firstCodepoint"`
}

// Manifest is the top-level catalog document.
type Manifest struct {
	Source string           `json:"source"`
	Count  int              `json:"count"`
	Fonts  []FontDescriptor `json:"fonts"`
}

// Load reads and validates the manifest at path.
func Load(path string) (*Manifest, error) {
	data, err := os.ReadFile(path)
	if err != nil {
		return nil, fmt.Errorf("read manifest: %w", err)
	}
	var m Manifest
	if err := json.Unmarshal(data, &m); err != nil {
		return nil, fmt.Errorf("parse manifest: %w", err)
	}
	if err := m.validate(); err != nil {
		return nil, err
	}
	return &m, nil
}

func (m *Manifest) validate() error {
	if m.Count == 0 || len(m.Fonts) == 0 {
		return fmt.Errorf("manifest is empty")
	}
	if m.Count != len(m.Fonts) {
		return fmt.Errorf("manifest count %d != len(fonts) %d", m.Count, len(m.Fonts))
	}
	for i, f := range m.Fonts {
		if f.Width <= 0 || f.Height <= 0 {
			return fmt.Errorf("font %d (%s) has non-positive dimensions %dx%d", i, f.Name, f.Width, f.Height)
		}
	}
	return nil
}
