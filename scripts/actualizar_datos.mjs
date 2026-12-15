// Actualiza los CSV del Backtest con las velas M1 del oro (XAUUSD) desde Dukascopy.
// Formato igual al export de MT5: fecha, hora, O, H, L, C, tickvol, vol, spread (separado por tabuladores, hora UTC).
import fs from 'node:fs';
import path from 'node:path';

const DIR = process.env.DATOS_DIR || 'datos';
const SIMBOLO = 'XAUUSD';
const CAB = '<DATE>\t<TIME>\t<OPEN>\t<HIGH>\t<LOW>\t<CLOSE>\t<TICKVOL>\t<VOL>\t<SPREAD>';
const p2 = n => String(n).padStart(2, '0');

async function traer(desde, hasta) {
  if (process.env.MOCK_JSON) return JSON.parse(fs.readFileSync(process.env.MOCK_JSON, 'utf8'));
  const { getHistoricalRates } = await import('dukascopy-node');
  return getHistoricalRates({ instrument: 'xauusd', dates: { from: desde, to: hasta }, timeframe: 'm1', priceType: 'bid', format: 'json', volumes: true });
}
const fila = v => {
  const d = new Date(v.timestamp);
  return `${d.getUTCFullYear()}.${p2(d.getUTCMonth() + 1)}.${p2(d.getUTCDate())}\t${p2(d.getUTCHours())}:${p2(d.getUTCMinutes())}:00\t${v.open.toFixed(3)}\t${v.high.toFixed(3)}\t${v.low.toFixed(3)}\t${v.close.toFixed(3)}\t${Math.max(1, Math.round(v.volume || 1))}\t0\t0`;
};
function ultimoTs(archivo) {
  if (!fs.existsSync(archivo)) return 0;
  const l = fs.readFileSync(archivo, 'utf8').trim().split(/\r?\n/);
  for (let i = l.length - 1; i > 0; i--) {
    const m = l[i].match(/^(\d{4})\.(\d{2})\.(\d{2})\t(\d{2}):(\d{2})/);
    if (m) return Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]);
  }
  return 0;
}
const RAIZ = process.env.RAIZ_DIR || '.';
// busca el CSV del año en la carpeta datos y, si no está ahí, en la raíz del repositorio
const archivoDe = anio => {
  const n = `${SIMBOLO}_M1_${anio}.csv`, a = path.join(DIR, n), b = path.join(RAIZ, n);
  return fs.existsSync(a) ? a : fs.existsSync(b) ? b : a;
};

const ahora = new Date();
const finConocido = Date.now() - 10 * 60e3; // evita velas incompletas
let desde = 0;
for (const a of [ahora.getUTCFullYear(), ahora.getUTCFullYear() - 1]) { desde = ultimoTs(archivoDe(a)); if (desde) break; }
if (!desde) desde = Date.UTC(ahora.getUTCFullYear(), 0, 1);
const ini = new Date(desde + 60e3);
console.log('Última vela guardada:', new Date(desde).toISOString(), '· pido desde', ini.toISOString());

let nuevas = [];
for (let t = ini.getTime(); t < finConocido; t += 7 * 864e5) {
  const a = new Date(t), b = new Date(Math.min(t + 7 * 864e5, finConocido));
  const r = await traer(a, b);
  nuevas = nuevas.concat(r.filter(v => v && v.open > 0 && v.timestamp > desde && v.timestamp <= finConocido));
  if (process.env.MOCK_JSON) break;
}
nuevas.sort((x, y) => x.timestamp - y.timestamp);
const vistos = new Set(); nuevas = nuevas.filter(v => !vistos.has(v.timestamp) && vistos.add(v.timestamp));
if (!nuevas.length) { console.log('No hay velas nuevas.'); process.exit(0); }

const porAnio = {};
nuevas.forEach(v => { const y = new Date(v.timestamp).getUTCFullYear(); (porAnio[y] = porAnio[y] || []).push(fila(v)); });
for (const [y, filas] of Object.entries(porAnio)) {
  const f = archivoDe(y);
  if (!fs.existsSync(f)) fs.writeFileSync(f, CAB + '\n');
  let txt = fs.readFileSync(f, 'utf8'); if (!txt.endsWith('\n')) txt += '\n';
  fs.writeFileSync(f, txt + filas.join('\n') + '\n');
  console.log(`${path.basename(f)}: +${filas.length} velas`);
}
// actualiza el texto de index.json
const ij = path.join(DIR, 'index.json');
if (fs.existsSync(ij)) {
  const j = JSON.parse(fs.readFileSync(ij, 'utf8')), ult = new Date(nuevas[nuevas.length - 1].timestamp);
  const meses = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
  const y = ult.getUTCFullYear(), nombre = `${SIMBOLO}_M1_${y}.csv`;
  let it = (j.archivos || []).find(x => x.archivo === nombre);
  if (!it) { it = { archivo: nombre, nombre: `${SIMBOLO} M1 · ${y}`, nota: '' }; j.archivos.unshift(it); }
  it.nota = `hasta ${ult.getUTCDate()} ${meses[ult.getUTCMonth()]} ${y} · se actualiza solo`;
  fs.writeFileSync(ij, JSON.stringify(j, null, 1) + '\n');
}
