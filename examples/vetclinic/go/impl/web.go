package impl

import (
	"net/http"
	"os"
	"path/filepath"
	"strings"
)

// SPA — экраны веб-кабинета из каталога сборки (web/dist): файл, если он есть, иначе index.html —
// адреса экранов (#/schedule, #/owners) разбирает клиент. API — под /api/v1, сюда не попадает.
func SPA(dir string) http.Handler {
	files := http.FileServer(http.Dir(dir))
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		p := filepath.Join(dir, filepath.Clean("/"+r.URL.Path))
		if st, err := os.Stat(p); err != nil || st.IsDir() && !strings.HasSuffix(r.URL.Path, "/") {
			http.ServeFile(w, r, filepath.Join(dir, "index.html"))
			return
		}
		files.ServeHTTP(w, r)
	})
}
