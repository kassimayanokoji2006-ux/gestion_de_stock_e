const texteEncoder = new TextEncoder()
const texteDecoder = new TextDecoder()
const maximumArchiverTaille = 10 * 1024 * 1024
const maximumExpandedTaille = 16 * 1024 * 1024

type EntreeZip = {
  name: string
  method: number
  compressedSize: number
  expandedSize: number
  localOffset: number
}

function xmlEscape(valeur: string) {
  return valeur.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&apos;')
}

function csvEscape(valeur: unknown) {
  let texte = String(valeur ?? '')
  if (/^[=+\-@\t\r]/.test(texte)) texte = `'${texte}`
  return `"${texte.replaceAll('"', '""')}"`
}

function colonneNom(indice: number) {
  let colonne = ''
  let restant = indice + 1
  while (restant > 0) {
    const chiffre = (restant - 1) % 26
    colonne = String.fromCharCode(65 + chiffre) + colonne
    restant = Math.floor((restant - 1) / 26)
  }
  return colonne
}

function crc32(donnees: Uint8Array) {
  let crc = 0xffffffff
  for (const octet of donnees) {
    crc ^= octet
    for (let bit = 0; bit < 8; bit += 1) crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0)
  }
  return (crc ^ 0xffffffff) >>> 0
}

function joindreBytes(chunks: Uint8Array[]) {
  const total = chunks.reduce((sum, bloc) => sum + bloc.length, 0)
  const resultat = new Uint8Array(total)
  let decalage = 0
  for (const bloc of chunks) {
    resultat.set(bloc, decalage)
    decalage += bloc.length
  }
  return resultat
}

function creerZip(files: Array<{ name: string; content: string }>) {
  const localChunks: Uint8Array[] = []
  const centralChunks: Uint8Array[] = []
  let localDecalage = 0

  for (const fichier of files) {
    const nom = texteEncoder.encode(fichier.name)
    const donnees = texteEncoder.encode(fichier.content)
    const checksum = crc32(donnees)
    const localEntete = new Uint8Array(30 + nom.length)
    const localVue = new DataView(localEntete.buffer)
    localVue.setUint32(0, 0x04034b50, true)
    localVue.setUint16(4, 20, true)
    localVue.setUint16(6, 0x0800, true)
    localVue.setUint16(8, 0, true)
    localVue.setUint32(14, checksum, true)
    localVue.setUint32(18, donnees.length, true)
    localVue.setUint32(22, donnees.length, true)
    localVue.setUint16(26, nom.length, true)
    localEntete.set(nom, 30)
    localChunks.push(localEntete, donnees)

    const centralEntete = new Uint8Array(46 + nom.length)
    const centralVue = new DataView(centralEntete.buffer)
    centralVue.setUint32(0, 0x02014b50, true)
    centralVue.setUint16(4, 20, true)
    centralVue.setUint16(6, 20, true)
    centralVue.setUint16(8, 0x0800, true)
    centralVue.setUint16(10, 0, true)
    centralVue.setUint32(16, checksum, true)
    centralVue.setUint32(20, donnees.length, true)
    centralVue.setUint32(24, donnees.length, true)
    centralVue.setUint16(28, nom.length, true)
    centralVue.setUint32(42, localDecalage, true)
    centralEntete.set(nom, 46)
    centralChunks.push(centralEntete)
    localDecalage += localEntete.length + donnees.length
  }

  const centralRepertoire = joindreBytes(centralChunks)
  const finEnregistrement = new Uint8Array(22)
  const finVue = new DataView(finEnregistrement.buffer)
  finVue.setUint32(0, 0x06054b50, true)
  finVue.setUint16(8, files.length, true)
  finVue.setUint16(10, files.length, true)
  finVue.setUint32(12, centralRepertoire.length, true)
  finVue.setUint32(16, localDecalage, true)
  return joindreBytes([...localChunks, centralRepertoire, finEnregistrement])
}

function construireFeuilleCalcul(headers: string[], rows: Array<Array<string | number | boolean>>) {
  const tousRows = [headers, ...rows]
  const feuilleRows = tousRows.map((ligne, ligneIndice) => {
    const cells = ligne.map((valeur, colonneIndice) => {
      const reference = `${colonneNom(colonneIndice)}${ligneIndice + 1}`
      if (typeof valeur === 'number' && Number.isFinite(valeur)) return `<c r="${reference}"><v>${valeur}</v></c>`
      if (typeof valeur === 'boolean') return `<c r="${reference}" t="b"><v>${valeur ? 1 : 0}</v></c>`
      return `<c r="${reference}" t="inlineStr"><is><t xml:space="preserve">${xmlEscape(String(valeur ?? ''))}</t></is></c>`
    }).join('')
    return `<row r="${ligneIndice + 1}">${cells}</row>`
  }).join('')

  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${feuilleRows}</sheetData></worksheet>`
}

export function telechargerCsv(filename: string, headers: string[], rows: Array<Array<unknown>>) {
  const csv = [headers, ...rows].map((ligne) => ligne.map(csvEscape).join(';')).join('\r\n')
  telechargerBloc(filename, new Blob(['\ufeff', csv], { type: 'text/csv;charset=utf-8' }))
}

export function telechargerXlsx(filename: string, headers: string[], rows: Array<Array<string | number | boolean>>) {
  const files = [
    { name: '[Content_Types].xml', content: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>' },
    { name: '_rels/.rels', content: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>' },
    { name: 'xl/workbook.xml', content: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Données" sheetId="1" r:id="rId1"/></sheets></workbook>' },
    { name: 'xl/_rels/workbook.xml.rels', content: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>' },
    { name: 'xl/worksheets/sheet1.xml', content: construireFeuilleCalcul(headers, rows) },
  ]
  const archiver = creerZip(files)
  telechargerBloc(filename, new Blob([archiver], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }))
}

function telechargerBloc(filename: string, bloc: Blob) {
  const url = URL.createObjectURL(bloc)
  const lien = document.createElement('a')
  lien.href = url
  lien.download = filename
  lien.click()
  URL.revokeObjectURL(url)
}

function analyserCsv(texte: string) {
  const delimiter = texte.split(/\r?\n/, 1)[0].includes(';') ? ';' : ','
  const rows: string[][] = []
  let ligne: string[] = []
  let cellule = ''
  let quoted = false

  for (let indice = 0; indice < texte.length; indice += 1) {
    const caractere = texte[indice]
    if (quoted && caractere === '"' && texte[indice + 1] === '"') {
      cellule += '"'
      indice += 1
    } else if (caractere === '"') {
      quoted = !quoted
    } else if (!quoted && caractere === delimiter) {
      ligne.push(cellule.trim())
      cellule = ''
    } else if (!quoted && (caractere === '\n' || caractere === '\r')) {
      if (caractere === '\r' && texte[indice + 1] === '\n') indice += 1
      ligne.push(cellule.trim())
      if (ligne.some(Boolean)) rows.push(ligne)
      ligne = []
      cellule = ''
    } else {
      cellule += caractere
    }
  }

  ligne.push(cellule.trim())
  if (ligne.some(Boolean)) rows.push(ligne)
  if (quoted) throw new Error('Le fichier CSV contient un champ entre guillemets qui n’est pas terminé.')
  return rows
}

function trouverZipEntries(donnees: Uint8Array) {
  const vue = new DataView(donnees.buffer, donnees.byteOffset, donnees.byteLength)
  const entries = new Map<string, EntreeZip>()
  let finDecalage = -1

  for (let decalage = Math.max(0, donnees.length - 65557); decalage <= donnees.length - 22; decalage += 1) {
    if (vue.getUint32(decalage, true) === 0x06054b50) finDecalage = decalage
  }
  if (finDecalage < 0) throw new Error('Le fichier Excel n’est pas une archive XLSX valide.')
  const entreeCompte = vue.getUint16(finDecalage + 10, true)
  const repertoireDecalage = vue.getUint32(finDecalage + 16, true)
  let decalage = repertoireDecalage
  let expandedTotal = 0

  for (let indice = 0; indice < entreeCompte; indice += 1) {
    if (decalage + 46 > donnees.length || vue.getUint32(decalage, true) !== 0x02014b50) {
      throw new Error('La structure du fichier XLSX est incomplète.')
    }
    const flags = vue.getUint16(decalage + 8, true)
    const methode = vue.getUint16(decalage + 10, true)
    const compresseTaille = vue.getUint32(decalage + 20, true)
    const expandedTaille = vue.getUint32(decalage + 24, true)
    const nomLength = vue.getUint16(decalage + 28, true)
    const supplementaireLength = vue.getUint16(decalage + 30, true)
    const commentLength = vue.getUint16(decalage + 32, true)
    const localDecalage = vue.getUint32(decalage + 42, true)
    const nomDebut = decalage + 46
    const nomFin = nomDebut + nomLength
    if (nomFin > donnees.length) throw new Error('Le fichier XLSX contient un nom de composant invalide.')
    const nom = texteDecoder.decode(donnees.subarray(nomDebut, nomFin))
    if ((flags & 1) !== 0) throw new Error('Les classeurs Excel chiffrés ne sont pas pris en charge.')
    if (methode !== 0 && methode !== 8) throw new Error(`Compression XLSX non prise en charge pour « ${nom} ».`)
    if (expandedTaille > maximumExpandedTaille) throw new Error('Un composant du fichier Excel dépasse la taille maximale autorisée.')
    expandedTotal += expandedTaille
    if (expandedTotal > maximumExpandedTaille) throw new Error('Le contenu décompressé du fichier Excel dépasse la taille maximale autorisée.')
    entries.set(nom, {
      name: nom,
      method: methode,
      compressedSize: compresseTaille,
      expandedSize: expandedTaille,
      localOffset: localDecalage,
    })
    decalage = nomFin + supplementaireLength + commentLength
  }
  return entries
}

async function lireZipEntree(donnees: Uint8Array, entree: EntreeZip) {
  const vue = new DataView(donnees.buffer, donnees.byteOffset, donnees.byteLength)
  const decalage = entree.localOffset
  if (decalage + 30 > donnees.length || vue.getUint32(decalage, true) !== 0x04034b50) {
    throw new Error(`Le composant « ${entree.name} » est incomplet.`)
  }
  const nomLength = vue.getUint16(decalage + 26, true)
  const supplementaireLength = vue.getUint16(decalage + 28, true)
  const debut = decalage + 30 + nomLength + supplementaireLength
  const fin = debut + entree.compressedSize
  if (fin > donnees.length) throw new Error(`Le composant « ${entree.name} » est tronqué.`)
  const compresse = donnees.subarray(debut, fin)

  if (entree.method === 0) return texteDecoder.decode(compresse)
  if (!('DecompressionStream' in globalThis)) throw new Error('La lecture des classeurs XLSX nécessite un navigateur récent.')

  const blocBytes = new Uint8Array(compresse.length)
  blocBytes.set(compresse)
  const stream = new Blob([blocBytes.buffer]).stream().pipeThrough(new DecompressionStream('deflate-raw'))
  const expanded = new Uint8Array(await new Response(stream).arrayBuffer())
  if (expanded.length !== entree.expandedSize) throw new Error(`La taille décompressée de « ${entree.name} » ne correspond pas au fichier.`)
  return texteDecoder.decode(expanded)
}

function analyserXml(xml: string, nom: string) {
  const document = new DOMParser().parseFromString(xml, 'application/xml')
  if (document.querySelector('parsererror')) throw new Error(`Le composant « ${nom} » n’est pas un XML valide.`)
  return document
}

function colonneIndice(reference: string) {
  const letters = reference.match(/^[A-Z]+/i)?.[0].toUpperCase()
  if (!letters) return 0
  let indice = 0
  for (const lettre of letters) indice = indice * 26 + lettre.charCodeAt(0) - 64
  return indice - 1
}

async function lireXlsxRows(fichier: File) {
  if (fichier.size > maximumArchiverTaille) throw new Error('Le fichier XLSX dépasse la limite de 10 Mo.')
  const donnees = new Uint8Array(await fichier.arrayBuffer())
  const entries = trouverZipEntries(donnees)
  const feuilleEntree = [...entries.values()]
    .filter((entree) => /^xl\/worksheets\/sheet\d+\.xml$/.test(entree.name))
    .sort((a, b) => a.name.localeCompare(b.name, 'en', { numeric: true }))[0]
  if (!feuilleEntree) throw new Error('Aucune feuille de calcul n’a été trouvée dans le fichier XLSX.')

  const stringsEntree = entries.get('xl/sharedStrings.xml')
  const sharedStrings = stringsEntree
    ? Array.from(analyserXml(await lireZipEntree(donnees, stringsEntree), stringsEntree.name).getElementsByTagName('si'))
      .map((article) => Array.from(article.getElementsByTagName('t')).map((partie) => partie.textContent ?? '').join(''))
    : []
  const feuille = analyserXml(await lireZipEntree(donnees, feuilleEntree), feuilleEntree.name)
  const rows: string[][] = []

  for (const ligne of Array.from(feuille.getElementsByTagName('row'))) {
    const values: string[] = []
    for (const cellule of Array.from(ligne.getElementsByTagName('c'))) {
      const indice = colonneIndice(cellule.getAttribute('r') ?? '')
      const type = cellule.getAttribute('t')
      let valeur = cellule.getElementsByTagName('v')[0]?.textContent ?? ''
      if (type === 's') {
        const sharedIndice = Number(valeur)
        if (!Number.isInteger(sharedIndice) || sharedIndice < 0 || sharedIndice >= sharedStrings.length) {
          throw new Error('Le fichier XLSX contient une référence de texte invalide.')
        }
        valeur = sharedStrings[sharedIndice]
      } else if (type === 'inlineStr') {
        valeur = Array.from(cellule.getElementsByTagName('t')).map((partie) => partie.textContent ?? '').join('')
      }
      values[indice] = valeur
    }
    rows.push(values.map((valeur) => valeur ?? ''))
  }
  return rows
}

export async function lireSpreadsheet(fichier: File) {
  if (fichier.size > maximumArchiverTaille) throw new Error('Le fichier dépasse la limite de 10 Mo.')
  const extension = fichier.name.split('.').pop()?.toLowerCase()
  const rows = extension === 'csv'
    ? analyserCsv(await fichier.text())
    : extension === 'xlsx'
      ? await lireXlsxRows(fichier)
      : (() => { throw new Error('Choisissez un fichier .csv ou .xlsx. Les anciens fichiers .xls ne sont pas pris en charge.') })()
  if (rows.length < 2) throw new Error('Le fichier ne contient aucune ligne de données.')
  const [headers, ...data] = rows
  return { headers: headers.map((entete) => entete.trim()), rows: data }
}
