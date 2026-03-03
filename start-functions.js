#!/usr/bin/env node
// Script para manter Firebase Functions rodando
const { spawn } = require('child_process');
const path = require('path');

console.log('🚀 Iniciando Firebase Functions Emulator...\n');

const firebase = spawn('firebase', ['emulators:start', '--only', 'functions'], {
  cwd: path.join(__dirname, 'functions'),
  stdio: 'inherit',
  shell: true
});

firebase.on('error', (err) => {
  console.error('❌ Erro ao iniciar Functions:', err);
  process.exit(1);
});

firebase.on('exit', (code) => {
  console.log(`\n⚠️ Functions terminado com código ${code}`);
});

// Evitar que o processo seja terminado
process.on('SIGTERM', () => {
  console.log('\n⚠️ Recebido SIGTERM, mantendo Functions rodando...');
});

process.on('SIGINT', () => {
  console.log('\n⚠️ Recebido SIGINT, mantendo Functions rodando...');
});
