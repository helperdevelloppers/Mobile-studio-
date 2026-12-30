import { useState } from 'react';
import JSZip from 'jszip';
import { Check, Copy, Download, FileCode2 } from 'lucide-react';
import { ANDROID_LIMITATIONS, ANDROID_PROJECT_FILES } from '../data/androidProject';

export function AndroidProjectView() {
  const [selectedPath, setSelectedPath] = useState<string>(ANDROID_PROJECT_FILES[5].path);
  const [copied, setCopied] = useState(false);
  const [downloadingZip, setDownloadingZip] = useState(false);

  const selectedFile =
    ANDROID_PROJECT_FILES.find((f) => f.path === selectedPath) ?? ANDROID_PROJECT_FILES[0];

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(selectedFile.content);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard API unavailable
    }
  };

  const handleDownloadSingle = () => {
    const blob = new Blob([selectedFile.content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = selectedFile.name;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  const handleDownloadZip = async () => {
    setDownloadingZip(true);
    try {
      const zip = new JSZip();
      for (const file of ANDROID_PROJECT_FILES) {
        zip.file(`StudioMobile-Android/${file.path}`, file.content);
      }
      const blob = await zip.generateAsync({ type: 'blob' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'StudioMobile-MediaProjection-Android.zip';
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    } finally {
      setDownloadingZip(false);
    }
  };

  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 pb-24 sm:px-6 md:pb-12">
      {/* Header & ZIP download */}
      <div className="mb-8 flex flex-wrap items-start justify-between gap-4 border-b border-[#252b38] pb-6">
        <div className="max-w-2xl">
          <h1 className="text-2xl font-semibold tracking-tight text-[#e8edf5]">
            Projet Android natif — MediaProjection & Étapes 1 à 7
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-[#9aa5b8]">
            Cet espace ne peut pas compiler d’APK Android via Gradle directement dans le navigateur.
            Le ZIP inclut le projet Kotlin/Jetpack Compose complet (avec{' '}
            <span className="font-mono text-[#c7d0e0]">MediaProjection</span> et{' '}
            <span className="font-mono text-[#c7d0e0]">AudioPlaybackCapture</span>) ainsi qu’un
            workflow <span className="font-mono text-[#c7d0e0]">.github/workflows/build-apk.yml</span>{' '}
            pour compiler l’APK installable gratuitement depuis votre téléphone sur GitHub Actions.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void handleDownloadZip()}
          disabled={downloadingZip}
          className="inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-[#3b82f6] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#2563eb] disabled:opacity-60"
        >
          <Download className="h-4 w-4" />
          <span>
            {downloadingZip
              ? 'Préparation du ZIP…'
              : 'Télécharger le projet (.zip)'}
          </span>
        </button>
      </div>

      {/* File browser + Code viewer */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-4">
          <h2 className="mb-3 text-sm font-medium text-[#b4bed0]">
            Fichiers du projet ({ANDROID_PROJECT_FILES.length})
          </h2>
          <div className="divide-y divide-[#252b38] overflow-hidden rounded-xl bg-[#151921] ring-1 ring-[#252b38]">
            {ANDROID_PROJECT_FILES.map((file) => {
              const active = file.path === selectedFile.path;
              return (
                <button
                  key={file.path}
                  type="button"
                  onClick={() => {
                    setSelectedPath(file.path);
                    setCopied(false);
                  }}
                  className={`flex w-full items-start gap-3 px-4 py-3 text-left transition-colors ${
                    active
                      ? 'bg-[#1f2633] text-white'
                      : 'text-[#b4bed0] hover:bg-[#191e28] hover:text-white'
                  }`}
                >
                  <FileCode2
                    className={`mt-0.5 h-4 w-4 shrink-0 ${
                      active ? 'text-[#3b82f6]' : 'text-[#687387]'
                    }`}
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-mono text-xs font-medium">
                      {file.name}
                    </span>
                    <span className="mt-0.5 block truncate text-[11px] text-[#7b869a]">
                      {file.summary}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex flex-col overflow-hidden rounded-xl bg-[#151921] ring-1 ring-[#252b38] lg:col-span-8">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#252b38] px-4 py-3">
            <span className="truncate font-mono text-xs text-[#c7d0e0]">
              {selectedFile.path}
            </span>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => void handleCopy()}
                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-md bg-[#1c212b] px-3 py-1.5 text-xs font-medium text-[#e8edf5] transition-colors hover:bg-[#252c39]"
              >
                {copied ? <Check className="h-3.5 w-3.5 text-[#22c55e]" /> : <Copy className="h-3.5 w-3.5" />}
                <span>{copied ? 'Copié' : 'Copier'}</span>
              </button>
              <button
                type="button"
                onClick={handleDownloadSingle}
                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-md bg-[#1c212b] px-3 py-1.5 text-xs font-medium text-[#e8edf5] transition-colors hover:bg-[#252c39]"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Fichier</span>
              </button>
            </div>
          </div>

          <pre className="max-h-[560px] flex-1 overflow-auto bg-[#0b0d11] p-4 font-mono text-xs leading-relaxed text-[#d7dfec]">
            <code>{selectedFile.content}</code>
          </pre>
        </div>
      </section>

      {/* Honest Android limitations & free open-source alternatives */}
      <section className="mt-12 border-t border-[#252b38] pt-8">
        <h2 className="text-lg font-semibold text-[#e8edf5]">
          Limitations Android et alternatives open source prévues
        </h2>
        <p className="mt-1 text-sm text-[#9aa5b8]">
          Transparence technique sur les contraintes système pour les étapes suivantes du projet.
        </p>

        <div className="mt-5 overflow-x-auto rounded-xl bg-[#151921] ring-1 ring-[#252b38]">
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead className="border-b border-[#252b38] text-xs font-medium text-[#8e98aa]">
              <tr>
                <th className="px-4 py-3">Fonctionnalité</th>
                <th className="px-4 py-3">Contrainte Android</th>
                <th className="px-4 py-3">Alternative gratuite et open source</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#252b38] text-xs leading-relaxed">
              {ANDROID_LIMITATIONS.map((row) => (
                <tr key={row.feature}>
                  <td className="px-4 py-3.5 font-medium text-[#e8edf5]">
                    {row.feature}
                  </td>
                  <td className="px-4 py-3.5 text-[#9aa5b8]">{row.constraint}</td>
                  <td className="px-4 py-3.5 text-[#c7d0e0]">{row.alternative}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </main>
  );
}
