import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';

const ROOT = process.cwd();

const SECRET_PATTERNS = [
  { name: 'Chave privada PEM', regex: /-----BEGIN [A-Z ]*PRIVATE KEY-----/ },
  { name: 'Supabase service_role JWT/chave', regex: /service_role['"\s:=]+[A-Za-z0-9._-]{20,}/i },
  {
    name: 'Pluggy clientSecret hardcoded',
    regex: /PLUGGY_CLIENT_SECRET\s*=\s*(?!seu-pluggy-client-secret)[A-Za-z0-9._-]{8,}/,
  },
  { name: 'Token GitHub PAT', regex: /\bgh[pousr]_[A-Za-z0-9]{20,}\b/ },
];

const IGNORE_FILES = new Set(['scripts/check-secrets.mjs', 'package-lock.json']);

function getTrackedFiles() {
  const output = execSync('git ls-files', { cwd: ROOT, encoding: 'utf8' });
  return output.split(/\r?\n/).filter(Boolean);
}

function walkDir(dir) {
  if (!fs.existsSync(dir)) return [];
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...walkDir(full));
    } else {
      files.push(full);
    }
  }
  return files;
}

const failures = [];

for (const relPath of getTrackedFiles()) {
  if (IGNORE_FILES.has(relPath)) continue;
  const normalizedRel = relPath.replace(/\\/g, '/');
  const base = path.basename(relPath);
  if (
    (base === '.env' ||
      base.startsWith('.env.') ||
      base === '.dev.vars' ||
      base.startsWith('.dev.vars.')) &&
    !base.endsWith('.example')
  ) {
    failures.push(`Arquivo de segredo rastreado no Git: ${relPath}`);
    continue;
  }

  const fullPath = path.join(ROOT, relPath);
  if (!fs.existsSync(fullPath) || fs.statSync(fullPath).isDirectory()) continue;
  const content = fs.readFileSync(fullPath, 'utf8');

  for (const rule of SECRET_PATTERNS) {
    if (rule.regex.test(content)) {
      failures.push(`${rule.name} detectado em ${relPath}`);
    }
  }

  if (
    (normalizedRel.startsWith('frontend/src/') || normalizedRel.startsWith('worker/src/')) &&
    /dangerouslySetInnerHTML/.test(content)
  ) {
    failures.push(`dangerouslySetInnerHTML proibido detectado em ${relPath}`);
  }
}

const distDir = path.join(ROOT, 'frontend', 'dist');
for (const distFile of walkDir(distDir)) {
  if (!/\.(js|html|css)$/.test(distFile)) continue;
  const content = fs.readFileSync(distFile, 'utf8');
  for (const rule of SECRET_PATTERNS) {
    if (rule.regex.test(content)) {
      failures.push(
        `${rule.name} detectado no pacote publicado (${path.relative(ROOT, distFile)})`
      );
    }
  }
  const baseDist = path.basename(distFile);
  if (baseDist.startsWith('index-') && /dangerouslySetInnerHTML/.test(content)) {
    failures.push(`dangerouslySetInnerHTML no bundle da aplicação (${baseDist})`);
  }
}

if (failures.length > 0) {
  console.error('FALHA NA VERIFICAÇÃO DE SEGREDOS:');
  for (const f of failures) console.error(` - ${f}`);
  process.exit(1);
}

console.log('Verificação de segredos concluída: nenhum segredo ou padrão proibido encontrado.');
