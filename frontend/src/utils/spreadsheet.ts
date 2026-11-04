const textEncoder = new TextEncoder()
const textDecoder = new TextDecoder()
const maximumArchiveSize = 10 * 1024 * 1024
const maximumExpandedSize = 16 * 1024 * 1024

type ZipEntry = {
  name: string
  method: number
  compressedSize: number
  expandedSize: number
  localOffset: number
}

function xmlEscape(value: string) {
  return value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&apos;')
}

function csvEscape(value: unknown) {
  let text = String(value ?? '')
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`
  return `"${text.replaceAll('"', '""')}"`
}

function columnName(index: number) {
  let column = ''
  let remaining = index + 1
  while (remaining > 0) {
    const digit = (remaining - 1) % 26
    column = String.fromCharCode(65 + digit) + column
    remaining = Math.floor((remaining - 1) / 26)
  }
  return column
}

function crc32(data: Uint8Array) {
  let crc = 0xffffffff
  for (const byte of data) {
    crc ^= byte
    for (let bit = 0; bit < 8; bit += 1) crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0)
  }
  return (crc ^ 0xffffffff) >>> 0
}

function joinBytes(chunks: Uint8Array[]) {
  const total = chunks.reduce((sum, chunk) => sum + chunk.length, 0)
  const result = new Uint8Array(total)
  let offset = 0
  for (const chunk of chunks) {
    result.set(chunk, offset)
    offset += chunk.length
  }
  return result
}

function makeZip(files: Array<{ name: string; content: string }>) {
  const localChunks: Uint8Array[] = []
  const centralChunks: Uint8Array[] = []
  let localOffset = 0

  for (const file of files) {
    const name = textEncoder.encode(file.name)
    const data = textEncoder.encode(file.content)
    const checksum = crc32(data)
    const localHeader = new Uint8Array(30 + name.length)
    const localView = new DataView(localHeader.buffer)
    localView.setUint32(0, 0x04034b50, true)
    localView.setUint16(4, 20, true)
    localView.setUint16(6, 0x0800, true)
    localView.setUint16(8, 0, true)
    localView.setUint32(14, checksum, true)
    localView.setUint32(18, data.length, true)
    localView.setUint32(22, data.length, true)
    localView.setUint16(26, name.length, true)
    localHeader.set(name, 30)
    localChunks.push(localHeader, data)

    const centralHeader = new Uint8Array(46 + name.length)
    const centralView = new DataView(centralHeader.buffer)
    centralView.setUint32(0, 0x02014b50, true)
    centralView.setUint16(4, 20, true)
    centralView.setUint16(6, 20, true)
    centralView.setUint16(8, 0x0800, true)
    centralView.setUint16(10, 0, true)
    centralView.setUint32(16, checksum, true)
    centralView.setUint32(20, data.length, true)
    centralView.setUint32(24, data.length, true)
    centralView.setUint16(28, name.length, true)
    centralView.setUint32(42, localOffset, true)
    centralHeader.set(name, 46)
    centralChunks.push(centralHeader)
    localOffset += localHeader.length + data.length
  }

  const centralDirectory = joinBytes(centralChunks)
  const endRecord = new Uint8Array(22)
  const endView = new DataView(endRecord.buffer)
  endView.setUint32(0, 0x06054b50, true)
  endView.setUint16(8, files.length, true)
  endView.setUint16(10, files.length, true)
  endView.setUint32(12, centralDirectory.length, true)
  endView.setUint32(16, localOffset, true)
  return joinBytes([...localChunks, centralDirectory, endRecord])
}

function buildWorksheet(headers: string[], rows: Array<Array<string | number | boolean>>) {
  const allRows = [headers, ...rows]
  const sheetRows = allRows.map((row, rowIndex) => {
    const cells = row.map((value, columnIndex) => {
      const reference = `${columnName(columnIndex)}${rowIndex + 1}`
      if (typeof value === 'number' && Number.isFinite(value)) return `<c r="${reference}"><v>${value}</v></c>`
      if (typeof value === 'boolean') return `<c r="${reference}" t="b"><v>${value ? 1 : 0}</v></c>`
      return `<c r="${reference}" t="inlineStr"><is><t xml:space="preserve">${xmlEscape(String(value ?? ''))}</t></is></c>`
    }).join('')
    return `<row r="${rowIndex + 1}">${cells}</row>`
  }).join('')

  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${sheetRows}</sheetData></worksheet>`
}

export function downloadCsv(filename: string, headers: string[], rows: Array<Array<unknown>>) {
  const csv = [headers, ...rows].map((row) => row.map(csvEscape).join(';')).join('\r\n')
  downloadBlob(filename, new Blob(['\ufeff', csv], { type: 'text/csv;charset=utf-8' }))
}

export function downloadXlsx(filename: string, headers: string[], rows: Array<Array<string | number | boolean>>) {
  const files = [
    { name: '[Content_Types].xml', content: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>' },
    { name: '_rels/.rels', content: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>' },
    { name: 'xl/workbook.xml', content: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Données" sheetId="1" r:id="rId1"/></sheets></workbook>' },
    { name: 'xl/_rels/workbook.xml.rels', content: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>' },
    { name: 'xl/worksheets/sheet1.xml', content: buildWorksheet(headers, rows) },
  ]
  const archive = makeZip(files)
  downloadBlob(filename, new Blob([archive], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }))
}

function downloadBlob(filename: string, blob: Blob) {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.click()
  URL.revokeObjectURL(url)
}

function parseCsv(text: string) {
  const delimiter = text.split(/\r?\n/, 1)[0].includes(';') ? ';' : ','
  const rows: string[][] = []
  let row: string[] = []
  let cell = ''
  let quoted = false

  for (let index = 0; index < text.length; index += 1) {
    const char = text[index]
    if (quoted && char === '"' && text[index + 1] === '"') {
      cell += '"'
      index += 1
    } else if (char === '"') {
      quoted = !quoted
    } else if (!quoted && char === delimiter) {
      row.push(cell.trim())
      cell = ''
    } else if (!quoted && (char === '\n' || char === '\r')) {
      if (char === '\r' && text[index + 1] === '\n') index += 1
      row.push(cell.trim())
      if (row.some(Boolean)) rows.push(row)
      row = []
      cell = ''
    } else {
      cell += char
    }
  }

  row.push(cell.trim())
  if (row.some(Boolean)) rows.push(row)
  if (quoted) throw new Error('Le fichier CSV contient un champ entre guillemets qui n’est pas terminé.')
  return rows
}

function findZipEntries(data: Uint8Array) {
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength)
  const entries = new Map<string, ZipEntry>()
  let endOffset = -1

  for (let offset = Math.max(0, data.length - 65557); offset <= data.length - 22; offset += 1) {
    if (view.getUint32(offset, true) === 0x06054b50) endOffset = offset
  }
  if (endOffset < 0) throw new Error('Le fichier Excel n’est pas une archive XLSX valide.')
  const entryCount = view.getUint16(endOffset + 10, true)
  const directoryOffset = view.getUint32(endOffset + 16, true)
  let offset = directoryOffset
  let expandedTotal = 0

  for (let index = 0; index < entryCount; index += 1) {
    if (offset + 46 > data.length || view.getUint32(offset, true) !== 0x02014b50) {
      throw new Error('La structure du fichier XLSX est incomplète.')
    }
    const flags = view.getUint16(offset + 8, true)
    const method = view.getUint16(offset + 10, true)
    const compressedSize = view.getUint32(offset + 20, true)
    const expandedSize = view.getUint32(offset + 24, true)
    const nameLength = view.getUint16(offset + 28, true)
    const extraLength = view.getUint16(offset + 30, true)
    const commentLength = view.getUint16(offset + 32, true)
    const localOffset = view.getUint32(offset + 42, true)
    const nameStart = offset + 46
    const nameEnd = nameStart + nameLength
    if (nameEnd > data.length) throw new Error('Le fichier XLSX contient un nom de composant invalide.')
    const name = textDecoder.decode(data.subarray(nameStart, nameEnd))
    if ((flags & 1) !== 0) throw new Error('Les classeurs Excel chiffrés ne sont pas pris en charge.')
    if (method !== 0 && method !== 8) throw new Error(`Compression XLSX non prise en charge pour « ${name} ».`)
    if (expandedSize > maximumExpandedSize) throw new Error('Un composant du fichier Excel dépasse la taille maximale autorisée.')
    expandedTotal += expandedSize
    if (expandedTotal > maximumExpandedSize) throw new Error('Le contenu décompressé du fichier Excel dépasse la taille maximale autorisée.')
    entries.set(name, { name, method, compressedSize, expandedSize, localOffset })
    offset = nameEnd + extraLength + commentLength
  }
  return entries
}

async function readZipEntry(data: Uint8Array, entry: ZipEntry) {
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength)
  const offset = entry.localOffset
  if (offset + 30 > data.length || view.getUint32(offset, true) !== 0x04034b50) {
    throw new Error(`Le composant « ${entry.name} » est incomplet.`)
  }
  const nameLength = view.getUint16(offset + 26, true)
  const extraLength = view.getUint16(offset + 28, true)
  const start = offset + 30 + nameLength + extraLength
  const end = start + entry.compressedSize
  if (end > data.length) throw new Error(`Le composant « ${entry.name} » est tronqué.`)
  const compressed = data.subarray(start, end)

  if (entry.method === 0) return textDecoder.decode(compressed)
  if (!('DecompressionStream' in globalThis)) throw new Error('La lecture des classeurs XLSX nécessite un navigateur récent.')

  const blobBytes = new Uint8Array(compressed.length)
  blobBytes.set(compressed)
  const stream = new Blob([blobBytes.buffer]).stream().pipeThrough(new DecompressionStream('deflate-raw'))
  const expanded = new Uint8Array(await new Response(stream).arrayBuffer())
  if (expanded.length !== entry.expandedSize) throw new Error(`La taille décompressée de « ${entry.name} » ne correspond pas au fichier.`)
  return textDecoder.decode(expanded)
}

function parseXml(xml: string, name: string) {
  const document = new DOMParser().parseFromString(xml, 'application/xml')
  if (document.querySelector('parsererror')) throw new Error(`Le composant « ${name} » n’est pas un XML valide.`)
  return document
}

function columnIndex(reference: string) {
  const letters = reference.match(/^[A-Z]+/i)?.[0].toUpperCase()
  if (!letters) return 0
  let index = 0
  for (const letter of letters) index = index * 26 + letter.charCodeAt(0) - 64
  return index - 1
}

async function readXlsxRows(file: File) {
  if (file.size > maximumArchiveSize) throw new Error('Le fichier XLSX dépasse la limite de 10 Mo.')
  const data = new Uint8Array(await file.arrayBuffer())
  const entries = findZipEntries(data)
  const sheetEntry = [...entries.values()]
    .filter((entry) => /^xl\/worksheets\/sheet\d+\.xml$/.test(entry.name))
    .sort((a, b) => a.name.localeCompare(b.name, 'en', { numeric: true }))[0]
  if (!sheetEntry) throw new Error('Aucune feuille de calcul n’a été trouvée dans le fichier XLSX.')

  const stringsEntry = entries.get('xl/sharedStrings.xml')
  const sharedStrings = stringsEntry
    ? Array.from(parseXml(await readZipEntry(data, stringsEntry), stringsEntry.name).getElementsByTagName('si'))
      .map((item) => Array.from(item.getElementsByTagName('t')).map((part) => part.textContent ?? '').join(''))
    : []
  const sheet = parseXml(await readZipEntry(data, sheetEntry), sheetEntry.name)
  const rows: string[][] = []

  for (const row of Array.from(sheet.getElementsByTagName('row'))) {
    const values: string[] = []
    for (const cell of Array.from(row.getElementsByTagName('c'))) {
      const index = columnIndex(cell.getAttribute('r') ?? '')
      const type = cell.getAttribute('t')
      let value = cell.getElementsByTagName('v')[0]?.textContent ?? ''
      if (type === 's') {
        const sharedIndex = Number(value)
        if (!Number.isInteger(sharedIndex) || sharedIndex < 0 || sharedIndex >= sharedStrings.length) {
          throw new Error('Le fichier XLSX contient une référence de texte invalide.')
        }
        value = sharedStrings[sharedIndex]
      } else if (type === 'inlineStr') {
        value = Array.from(cell.getElementsByTagName('t')).map((part) => part.textContent ?? '').join('')
      }
      values[index] = value
    }
    rows.push(values.map((value) => value ?? ''))
  }
  return rows
}

export async function readSpreadsheet(file: File) {
  if (file.size > maximumArchiveSize) throw new Error('Le fichier dépasse la limite de 10 Mo.')
  const extension = file.name.split('.').pop()?.toLowerCase()
  const rows = extension === 'csv'
    ? parseCsv(await file.text())
    : extension === 'xlsx'
      ? await readXlsxRows(file)
      : (() => { throw new Error('Choisissez un fichier .csv ou .xlsx. Les anciens fichiers .xls ne sont pas pris en charge.') })()
  if (rows.length < 2) throw new Error('Le fichier ne contient aucune ligne de données.')
  const [headers, ...data] = rows
  return { headers: headers.map((header) => header.trim()), rows: data }
}
