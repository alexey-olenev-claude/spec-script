package mail

import (
	"bytes"
	"time"

	"github.com/go-pdf/fpdf"
	"golang.org/x/image/font/gofont/gobold"
	"golang.org/x/image/font/gofont/goregular"
)

// PDF раскладывает документ на страницу A4. Шрифт Go (с кириллицей) встроен в файл.
// Дата создания фиксирована — одинаковый счёт даёт одинаковый файл.
func PDF(d Document) ([]byte, error) {
	p := fpdf.New("P", "mm", "A4", "")
	p.SetCatalogSort(true) // порядок объектов в файле не зависит от обхода map
	p.SetCreationDate(time.Unix(0, 0).UTC())
	p.SetModificationDate(time.Unix(0, 0).UTC())
	p.AddUTF8FontFromBytes("go", "", goregular.TTF)
	p.AddUTF8FontFromBytes("go", "B", gobold.TTF)
	p.SetTitle(d.Title, true)
	p.AddPage()

	p.SetFont("go", "B", 11)
	p.CellFormat(0, 6, d.Seller.Name, "", 1, "L", false, 0, "")
	p.SetFont("go", "", 9)
	for _, l := range d.Seller.Details {
		p.CellFormat(0, 5, l, "", 1, "L", false, 0, "")
	}
	p.Ln(8)
	p.SetFont("go", "B", 16)
	p.CellFormat(0, 10, d.Title, "", 1, "L", false, 0, "")
	p.Ln(4)

	p.SetFont("go", "B", 10)
	p.CellFormat(140, 7, "Наименование", "B", 0, "L", false, 0, "")
	p.CellFormat(40, 7, "Сумма", "B", 1, "R", false, 0, "")
	p.SetFont("go", "", 10)
	for _, r := range d.Lines {
		p.CellFormat(140, 7, r.Name, "", 0, "L", false, 0, "")
		p.CellFormat(40, 7, r.Amount, "", 1, "R", false, 0, "")
	}
	p.Ln(2)
	for i, r := range d.Totals {
		if i == len(d.Totals)-1 || r.Name == "К оплате" {
			p.SetFont("go", "B", 11)
		} else {
			p.SetFont("go", "", 10)
		}
		p.CellFormat(140, 7, r.Name, "T", 0, "R", false, 0, "")
		p.CellFormat(40, 7, r.Amount, "T", 1, "R", false, 0, "")
	}
	if d.DueDate != "" {
		p.Ln(6)
		p.SetFont("go", "", 10)
		p.CellFormat(0, 6, "Оплатить до "+d.DueDate, "", 1, "L", false, 0, "")
	}

	var b bytes.Buffer
	if err := p.Output(&b); err != nil {
		return nil, err
	}
	return b.Bytes(), nil
}
