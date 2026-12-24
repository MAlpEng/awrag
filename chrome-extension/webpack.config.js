const path = require('path');
const CopyPlugin = require('copy-webpack-plugin');
const webpack = require('webpack');

// Determine extension variant (default to 'pro' if not specified)
const variant = process.env.EXTENSION_VARIANT || 'pro';
const manifestFile = variant === 'free' ? 'manifest.free.json' : 'manifest.json';

// Optik-Vorschau (echtes SidePanel mit Testdaten). Nur mit EXTENSION_PREVIEW=1
// gebaut - das ausgelieferte Paket enthaelt weder preview.js noch preview.html.
const withPreview = process.env.EXTENSION_PREVIEW === '1';

module.exports = {
  entry: {
    popup: './src/popup/index.tsx',
    content: './src/content/index.ts',
    background: './src/background/index.ts',
    ...(withPreview ? { preview: './src/preview/index.tsx' } : {}),
  },
  output: {
    path: path.resolve(__dirname, 'dist'),
    filename: '[name].js',
    clean: true
  },
  module: {
    rules: [
      {
        test: /\.tsx?$/,
        use: 'ts-loader',
        exclude: /node_modules/
      },
      {
        test: /\.css$/,
        use: ['style-loader', 'css-loader']
      }
    ]
  },
  resolve: {
    extensions: ['.tsx', '.ts', '.js']
  },
  plugins: [
    // Inject EXTENSION_VARIANT as compile-time constant
    new webpack.DefinePlugin({
      'process.env.EXTENSION_VARIANT': JSON.stringify(variant)
    }),
    // Copy appropriate manifest based on variant
    new CopyPlugin({
      patterns: [
        { from: manifestFile, to: 'manifest.json' },
        { from: 'public', to: '.' },
        ...(withPreview ? [{ from: 'preview.html', to: 'preview.html' }] : []),
      ]
    })
  ]
};
