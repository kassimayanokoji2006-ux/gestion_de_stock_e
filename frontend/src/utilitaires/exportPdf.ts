import { jsPDF } from 'jspdf'
import autoTable from 'jspdf-autotable'

type OptionsExportPdf = {
  filename: string
  title: string
  companyName?: string
  subtitle?: string
  headers: string[]
  rows: Array<Array<unknown>>
  metadata?: Array<[string, string]>
}

const couleurMarine: [number, number, number] = [5, 38, 89]
const couleurBleue: [number, number, number] = [22, 119, 249]
const couleurTexte: [number, number, number] = [31, 48, 69]
const couleurSecondaire: [number, number, number] = [91, 107, 126]

function nomFichierPdf(filename: string) {
  return `${filename.replace(/\.(csv|xlsx|pdf)$/i, '')}.pdf`
}

export function telechargerPdf({
  filename,
  title,
  companyName = 'StockManager',
  subtitle,
  headers,
  rows,
  metadata = [],
}: OptionsExportPdf) {
  const orientation = headers.length > 5 ? 'landscape' : 'portrait'
  const document = new jsPDF({ orientation, unit: 'mm', format: 'a4' })
  const largeurPage = document.internal.pageSize.getWidth()
  const marge = 14
  const hauteurBandeau = 22
  const titreY = 33
  document.setFont('helvetica', 'bold')
  document.setFontSize(15)
  const lignesTitre = document.splitTextToSize(title, largeurPage - marge * 2)
  document.setFont('helvetica', 'normal')
  document.setFontSize(8)
  const lignesSousTitre = subtitle
    ? document.splitTextToSize(subtitle, largeurPage - marge * 2)
    : []
  const sousTitreY = titreY + lignesTitre.length * 5.5 + 1
  const metadonneesY = sousTitreY + (lignesSousTitre.length > 0 ? lignesSousTitre.length * 4 + 3 : 2)
  const hauteurMetadonnees = Math.ceil(metadata.length / 2) * 9
  const debutTableau = metadonneesY + hauteurMetadonnees + 5
  const dateExport = new Intl.DateTimeFormat('fr-FR', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date())

  document.setProperties({
    title,
    subject: subtitle ?? title,
    author: companyName,
    creator: companyName,
  })

  autoTable(document, {
    head: [headers],
    body: rows.length > 0
      ? rows.map((row) => row.map((cell) => String(cell ?? '')))
      : [['Aucune donnée à afficher.', ...headers.slice(1).map(() => '')]],
    startY: debutTableau,
    margin: { top: debutTableau, right: marge, bottom: 18, left: marge },
    theme: 'grid',
    tableLineColor: [222, 234, 244],
    tableLineWidth: 0.15,
    styles: {
      font: 'helvetica',
      fontSize: headers.length > 7 ? 7 : 8,
      textColor: couleurTexte,
      cellPadding: 3,
      lineColor: [226, 234, 244],
      lineWidth: 0.15,
      overflow: 'linebreak',
      valign: 'middle',
    },
    headStyles: {
      fillColor: couleurMarine,
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: headers.length > 7 ? 7 : 8,
      cellPadding: 3.5,
    },
    alternateRowStyles: { fillColor: [243, 248, 253] },
    horizontalPageBreak: headers.length > 7,
    horizontalPageBreakRepeat: 0,
    didDrawPage: ({ pageNumber }) => {
      document.setFillColor(...couleurMarine)
      document.rect(0, 0, largeurPage, hauteurBandeau, 'F')
      document.setFillColor(...couleurBleue)
      document.rect(0, hauteurBandeau - 1.5, largeurPage, 1.5, 'F')

      document.setTextColor(255, 255, 255)
      document.setFont('helvetica', 'bold')
      document.setFontSize(10)
      document.text(companyName, marge, 9, { maxWidth: largeurPage - marge * 2 })
      document.setFont('helvetica', 'normal')
      document.setFontSize(7)
      document.text('GESTION COMMERCIALE', marge, 15)

      document.setTextColor(...couleurMarine)
      document.setFont('helvetica', 'bold')
      document.setFontSize(15)
      document.text(lignesTitre, marge, titreY)

      if (subtitle) {
        document.setTextColor(...couleurSecondaire)
        document.setFont('helvetica', 'normal')
        document.setFontSize(8)
        document.text(lignesSousTitre, marge, sousTitreY)
      }

      document.setFontSize(7)
      metadata.forEach(([label, value], index) => {
        const colonne = index % 2
        const ligne = Math.floor(index / 2)
        const x = marge + colonne * ((largeurPage - marge * 2) / 2)
        const y = metadonneesY + ligne * 9
        document.setTextColor(...couleurSecondaire)
        document.setFont('helvetica', 'normal')
        document.text(`${label} :`, x, y)
        document.setTextColor(...couleurTexte)
        document.setFont('helvetica', 'bold')
        document.text(value, x + 24, y, { maxWidth: (largeurPage - marge * 2) / 2 - 28 })
      })

      document.setDrawColor(226, 234, 244)
      document.line(marge, document.internal.pageSize.getHeight() - 13, largeurPage - marge, document.internal.pageSize.getHeight() - 13)
      document.setTextColor(...couleurSecondaire)
      document.setFont('helvetica', 'normal')
      document.setFontSize(7)
      document.text(`Généré le ${dateExport}`, marge, document.internal.pageSize.getHeight() - 8)
      document.text(
        `Page ${pageNumber} / {total_pages_count_string}`,
        largeurPage - marge,
        document.internal.pageSize.getHeight() - 8,
        { align: 'right' },
      )
    },
  })

  document.putTotalPages('{total_pages_count_string}')
  document.save(nomFichierPdf(filename))
}
