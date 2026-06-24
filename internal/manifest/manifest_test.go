package manifest

import (
	"path/filepath"
	"runtime"
	"testing"
)

// repoRoot resolves the repository root relative to this test file so the test
// works regardless of the working directory.
func repoRoot(t *testing.T) string {
	t.Helper()
	_, file, _, ok := runtime.Caller(0)
	if !ok {
		t.Fatal("cannot determine caller")
	}
	// this file: <root>/internal/manifest/manifest_test.go
	return filepath.Join(filepath.Dir(file), "..", "..")
}

func TestLoadRealManifest(t *testing.T) {
	path := filepath.Join(repoRoot(t), "assets", "fonts", "manifest.json")
	m, err := Load(path)
	if err != nil {
		t.Fatalf("Load: %v", err)
	}
	if m.Count != 817 {
		t.Errorf("count = %d, want 817", m.Count)
	}
	if len(m.Fonts) != m.Count {
		t.Errorf("len(fonts) = %d, want %d", len(m.Fonts), m.Count)
	}
	// Spot-check a known sheet resolved by filename.
	var found bool
	for _, f := range m.Fonts {
		if f.Name == "16X16-F1" {
			found = true
			if f.CellW == nil || *f.CellW != 16 || f.CellSource != "filename" {
				t.Errorf("16X16-F1: cellW/source = %v/%s, want 16/filename", f.CellW, f.CellSource)
			}
		}
	}
	if !found {
		t.Error("16X16-F1 not present in manifest")
	}
}

func TestValidateRejectsEmpty(t *testing.T) {
	m := &Manifest{Count: 0, Fonts: nil}
	if err := m.validate(); err == nil {
		t.Error("expected error for empty manifest")
	}
}
