'use strict';

// BotHost entry point.
// Download the Russian Trusted CA certificates before starting the HTTP server.
// NODE_EXTRA_CA_CERTS is passed to a child Node.js process because Node reads
// this variable when the process starts.

const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');

const CERTIFICATE_URLS = [
  'https://gu-st.ru/content/lending/russian_trusted_root_ca_pem.crt',
  'https://gu-st.ru/content/lending/russian_trusted_sub_ca_pem.crt'
];

const CERT_DIR = process.env.CERT_DIR || path.join(__dirname, 'certs', 'russian-trusted');
const CERT_FILE = path.join(CERT_DIR, 'russian_trusted_ca_bundle.crt');
const SERVER_FILE = path.join(__dirname, 'server.js');

async function downloadCertificate(url) {
  const response = await fetch(url, {
    headers: { 'User-Agent': 'gigachat-tilda-bothost/1.0' },
    signal: AbortSignal.timeout(30000)
  });

  if (!response.ok) {
    throw new Error(`Certificate download failed (${response.status}): ${url}`);
  }

  const certificate = await response.text();
  if (!certificate.includes('-----BEGIN CERTIFICATE-----')) {
    throw new Error(`The downloaded file is not a PEM certificate: ${url}`);
  }

  return certificate.endsWith('\n') ? certificate : `${certificate}\n`;
}

async function main() {
  try {
    if (!fs.existsSync(SERVER_FILE)) {
      throw new Error('server.js was not found in the project root.');
    }

    fs.mkdirSync(CERT_DIR, { recursive: true });

    const certificates = await Promise.all(
      CERTIFICATE_URLS.map(downloadCertificate)
    );

    fs.writeFileSync(CERT_FILE, certificates.join(''), 'utf8');
    console.log('Russian Trusted CA certificates downloaded.');

    const child = spawn(process.execPath, [SERVER_FILE], {
      cwd: __dirname,
      env: {
        ...process.env,
        NODE_EXTRA_CA_CERTS: CERT_FILE
      },
      stdio: 'inherit'
    });

    child.on('error', (error) => {
      console.error('Could not start the HTTP server:', error.message);
      process.exitCode = 1;
    });

    const stopChild = (signal) => {
      if (child.exitCode === null && child.signalCode === null) {
        child.kill(signal);
      }
    };

    const onSigterm = () => stopChild('SIGTERM');
    const onSigint = () => stopChild('SIGINT');

    process.once('SIGTERM', onSigterm);
    process.once('SIGINT', onSigint);

    child.on('exit', (code, signal) => {
      process.removeListener('SIGTERM', onSigterm);
      process.removeListener('SIGINT', onSigint);

      if (signal) {
        console.error(`HTTP server stopped after signal ${signal}.`);
        process.exitCode = 1;
        return;
      }

      process.exitCode = code ?? 1;
    });
  } catch (error) {
    console.error('Backend startup failed:', error.message);
    process.exitCode = 1;
  }
}

main();
