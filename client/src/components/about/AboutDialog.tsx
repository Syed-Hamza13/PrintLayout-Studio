import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Download,
  Github,
  Lightbulb,
  LoaderCircle,
  Mail,
  RefreshCw,
  ShieldCheck,
  SquareArrowOutUpRight,
  SquareCheckBig,
} from 'lucide-react';
import {
  APP_DESCRIPTION,
  APP_NAME,
  APP_TAGLINE,
  APP_VERSION,
  AUTHOR_GITHUB,
  AUTHOR_GITHUB_URL,
  AUTHOR_NAME,
  CONTACT_EMAIL,
  CONTACT_MAILTO,
  COPYRIGHT_HOLDER,
  COPYRIGHT_YEAR,
  IDEA_CREDITS_EMAIL,
  IDEA_CREDITS_MAILTO,
  IDEA_CREDITS_NAME,
  ISSUES_URL,
  LICENSE_HEADER,
  RELEASES_URL,
  REPO_URL,
  SOURCE_BROWSER_URL,
} from '@printlayout/shared';
import {
  applyAppUpdate,
  checkAppUpdates,
  pingServerHealth,
  type UpdateStatusResponse,
} from '../../services/api';
import { AppLogo } from '../common/AppLogo';
import { Badge, Button, Modal } from '../common/ui';

interface Props {
  open: boolean;
  onClose: () => void;
}

const FEATURES = [
  'N-up printing — 1 to 100 PDF pages on one physical sheet, with your own grid.',
  'True booklet imposition — saddle-stitch, folded quarto (2×2), octavo (4×2), and cut-and-nest signatures.',
  '3D Fold & Flip preview — watch each printed sheet fold and flip through the finished book before exporting.',
  'Reusable layout templates — save named settings presets on the server and apply them to future PDFs in one click.',
  'Tab-safe session & duplex control — uploaded PDFs and settings survive page reloads until you close the tab or click Remove.',
];

export function AboutDialog({ open, onClose }: Props) {
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [confirmingUpdate, setConfirmingUpdate] = useState(false);
  const [applyingUpdate, setApplyingUpdate] = useState(false);
  const [restarting, setRestarting] = useState(false);
  const [updateStatus, setUpdateStatus] = useState<UpdateStatusResponse | null>(null);
  const [updateNotice, setUpdateNotice] = useState<string | null>(null);
  const [updateError, setUpdateError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) setConfirmingUpdate(false);
  }, [open]);

  useEffect(() => {
    if (!restarting) return;
    let active = true;
    let poll: number | null = null;
    // Wait until the old process exits cleanly before polling for the newly updated server.
    const startDelay = window.setTimeout(() => {
      if (!active) return;
      poll = window.setInterval(async () => {
        if (!active) return;
        const up = await pingServerHealth();
        if (up && active) {
          if (poll !== null) window.clearInterval(poll);
          window.location.reload();
        }
      }, 850);
    }, 1800);
    const timeout = window.setTimeout(() => {
      if (active) {
        window.clearTimeout(startDelay);
        if (poll !== null) window.clearInterval(poll);
        setRestarting(false);
        setApplyingUpdate(false);
        setUpdateError('Restart took too long. Please refresh the browser or reopen the app.');
      }
    }, 45_000);
    return () => {
      active = false;
      window.clearTimeout(startDelay);
      if (poll !== null) window.clearInterval(poll);
      window.clearTimeout(timeout);
    };
  }, [restarting]);

  const handleCheckUpdates = async () => {
    setCheckingUpdate(true);
    setConfirmingUpdate(false);
    setUpdateError(null);
    setUpdateNotice(null);
    try {
      const status = await checkAppUpdates();
      setUpdateStatus(status);
      if (status.error) setUpdateError('Could not check for updates right now. Check your internet connection.');
    } catch {
      setUpdateError('Could not check for updates right now. Check your internet connection.');
    } finally {
      setCheckingUpdate(false);
    }
  };

  const handleApplyUpdate = async () => {
    setConfirmingUpdate(false);
    setApplyingUpdate(true);
    setUpdateError(null);
    setUpdateNotice(null);
    try {
      const result = await applyAppUpdate();
      setUpdateNotice(result.message);
      if (result.status === 'restarting') {
        setRestarting(true);
      } else {
        setApplyingUpdate(false);
        if (result.status === 'updated') {
          await handleCheckUpdates();
        }
      }
    } catch (cause) {
      setApplyingUpdate(false);
      setUpdateError(cause instanceof Error ? cause.message : 'Update could not be installed.');
    }
  };

  const currentVer = updateStatus?.currentVersion ?? APP_VERSION;
  const latestVer = updateStatus?.latestVersion ?? currentVer;
  const versionDiffers = latestVer !== currentVer;
  const updateSummaryLabel = versionDiffers
    ? `Update available: v${currentVer} → v${latestVer}`
    : `New update available (v${latestVer})`;
  const confirmPrompt = versionDiffers
    ? `Do you want to update PrintLayout Studio from v${currentVer} to v${latestVer}?`
    : `Do you want to install the latest update for v${latestVer}?`;

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`About ${APP_NAME}`}
      labelledBy="about-dialog-title"
      maxWidthClass="max-w-2xl"
      footer={
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs text-ink-500">
            © {COPYRIGHT_YEAR} {COPYRIGHT_HOLDER} · {LICENSE_HEADER}
          </p>
          <Button variant="primary" onClick={onClose}>
            Close
          </Button>
        </div>
      }
    >
      <div className="space-y-5">
        <div className="flex items-start gap-3">
          <AppLogo size="lg" />
          <div>
            <h3 className="text-base font-semibold text-ink-900">{APP_NAME}</h3>
            <p className="text-sm text-ink-600">{APP_TAGLINE}</p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              <Badge tone="info">Version v{APP_VERSION}</Badge>
              <Badge tone="good">
                <SquareCheckBig size={12} />
                Open source · MIT
              </Badge>
              <Badge>
                <ShieldCheck size={12} />
                Runs locally
              </Badge>
            </div>
          </div>
        </div>

        <section className="space-y-1.5">
          <h4 className="field-label">Overview</h4>
          <p className="text-sm leading-relaxed text-ink-700">{APP_DESCRIPTION}</p>
        </section>

        <section className="space-y-2.5 rounded-xl border border-ink-200 bg-ink-50 p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h4 className="field-label">Updates</h4>
              <p className="mt-0.5 text-xs text-ink-600">
                Current version: <strong>v{currentVer}</strong>
              </p>
            </div>
            <Button
              size="sm"
              onClick={() => void handleCheckUpdates()}
              disabled={checkingUpdate || applyingUpdate || restarting}
            >
              <RefreshCw size={13} className={checkingUpdate ? 'animate-spin' : ''} />
              {checkingUpdate ? 'Checking…' : 'Check for updates'}
            </Button>
          </div>

          {updateError && (
            <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
              {updateError}{' '}
              <a
                href={updateStatus?.releaseUrl ?? RELEASES_URL}
                target="_blank"
                rel="noreferrer"
                className="font-semibold underline"
              >
                Download manually →
              </a>
            </div>
          )}

          {updateStatus && !updateStatus.error && !updateStatus.updateAvailable && !restarting && (
            <div className="flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-900">
              <CheckCircle2 size={14} className="shrink-0 text-emerald-600" />
              <span>Up to date (v{currentVer})</span>
            </div>
          )}

          {updateStatus && updateStatus.updateAvailable && updateStatus.buildPending && !restarting && (
            <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
              <p className="font-semibold">{updateSummaryLabel}</p>
              <p className="mt-1 text-[11px] text-amber-800">
                This update is currently being prepared. Please click <strong>Check for updates</strong> again in a
                minute.
              </p>
            </div>
          )}

          {updateStatus && updateStatus.updateAvailable && !updateStatus.buildPending && !restarting && (
            <div className="space-y-2.5 rounded-lg border border-brand-200 bg-brand-50 px-3 py-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0 flex-1 text-xs">
                  <p className="font-semibold text-brand-900">{updateSummaryLabel}</p>
                  <p className="mt-0.5 text-[11px] text-brand-800">
                    Your templates and open PDF stay safe during the update.
                  </p>
                </div>
                {!confirmingUpdate && (
                  updateStatus.canAutoUpdate ? (
                    <Button
                      variant="primary"
                      size="sm"
                      onClick={() => setConfirmingUpdate(true)}
                      disabled={applyingUpdate}
                    >
                      {applyingUpdate ? <LoaderCircle size={13} className="animate-spin" /> : <Download size={13} />}
                      {applyingUpdate ? 'Updating…' : 'Update now'}
                    </Button>
                  ) : (
                    <a
                      href={updateStatus.releaseUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 rounded-lg bg-brand-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-brand-700"
                    >
                      Download update →
                    </a>
                  )
                )}
              </div>

              {confirmingUpdate && !applyingUpdate && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-brand-200 bg-white px-3 py-2 text-xs">
                  <span className="font-medium text-ink-900">{confirmPrompt}</span>
                  <div className="flex items-center gap-1.5">
                    <Button size="sm" onClick={() => setConfirmingUpdate(false)}>
                      Cancel
                    </Button>
                    <Button variant="primary" size="sm" onClick={() => void handleApplyUpdate()}>
                      Yes, update
                    </Button>
                  </div>
                </div>
              )}
            </div>
          )}

          {(restarting || updateNotice) && !updateError && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-brand-200 bg-white px-3 py-2 text-xs text-brand-900">
              <span className="inline-flex items-center gap-1.5 font-medium">
                {restarting && <LoaderCircle size={14} className="animate-spin text-brand-600" />}
                {restarting ? 'Installing update and restarting PrintLayout Studio…' : updateNotice}
              </span>
              {!restarting && (
                <Button size="sm" variant="primary" onClick={() => window.location.reload()}>
                  Reload page
                </Button>
              )}
            </div>
          )}
        </section>

        <section className="space-y-2">
          <h4 className="field-label">What it does</h4>
          <ul className="space-y-1.5">
            {FEATURES.map((feature) => (
              <li key={feature} className="flex gap-2 text-sm text-ink-700">
                <SquareCheckBig size={15} className="mt-0.5 shrink-0 text-brand-600" />
                <span>{feature}</span>
              </li>
            ))}
          </ul>
        </section>

        <section className="space-y-2 rounded-xl border border-ink-200 bg-ink-50 p-3.5">
          <h4 className="field-label">Author</h4>
          <div className="flex items-center gap-2.5">
            <img
              src={`${AUTHOR_GITHUB_URL}.png?size=64`}
              alt=""
              width={40}
              height={40}
              className="h-10 w-10 rounded-full border border-ink-200 bg-white object-cover"
              onError={(event) => {
                event.currentTarget.style.visibility = 'hidden';
              }}
            />
            <div>
              <p className="text-sm font-semibold text-ink-900">{AUTHOR_NAME}</p>
              <a
                className="inline-flex items-center gap-1 text-xs font-medium text-brand-700 hover:underline"
                href={AUTHOR_GITHUB_URL}
                target="_blank"
                rel="noreferrer"
              >
                <Github size={13} />@{AUTHOR_GITHUB}
              </a>
            </div>
          </div>
        </section>

        <section className="space-y-2 rounded-xl border border-amber-200/80 bg-amber-50/70 p-3.5">
          <h4 className="field-label text-amber-800">Idea &amp; Special Thanks</h4>
          <div className="flex items-start gap-2.5">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-amber-200 bg-white text-amber-600">
              <Lightbulb size={18} />
            </span>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-ink-900">{IDEA_CREDITS_NAME}</p>
              <p className="mt-0.5 text-xs leading-relaxed text-ink-600">
                Special thanks for inspiring the concept, sharing real-world printshop imposition requirements, and
                guiding how the folded booklet layout should work throughout development.
              </p>
              <a
                className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-brand-700 hover:underline"
                href={IDEA_CREDITS_MAILTO}
              >
                <Mail size={13} />
                {IDEA_CREDITS_EMAIL}
              </a>
            </div>
          </div>
        </section>

        <section className="space-y-2">
          <h4 className="field-label">Links and contact</h4>
          <div className="grid gap-2 sm:grid-cols-2">
            <AboutLink icon={<Github size={15} />} label="GitHub repository" href={REPO_URL} />
            <AboutLink icon={<SquareArrowOutUpRight size={15} />} label="Report an issue" href={ISSUES_URL} />
            <AboutLink icon={<SquareArrowOutUpRight size={15} />} label="Browse the source" href={SOURCE_BROWSER_URL} />
            <a
              href={CONTACT_MAILTO}
              className="flex items-center gap-2 rounded-lg border border-ink-200 bg-white px-3 py-2 text-sm text-ink-800 transition hover:border-brand-300 hover:bg-brand-50"
            >
              <Mail size={15} className="text-brand-600" />
              <span className="min-w-0">
                <span className="block font-medium">Gmail contact</span>
                <span className="block truncate text-xs text-ink-500">{CONTACT_EMAIL}</span>
              </span>
            </a>
          </div>
          <p className="text-xs text-ink-500">
            {APP_NAME} is free and open source under the {LICENSE_HEADER}. Inspect it, copy it, or run it entirely on
            your own machine — your PDFs are never sent anywhere.
          </p>
        </section>
      </div>
    </Modal>
  );
}

function AboutLink({ icon, label, href }: { icon: React.ReactNode; label: string; href: string }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      className="flex items-center gap-2 rounded-lg border border-ink-200 bg-white px-3 py-2 text-sm font-medium text-ink-800 transition hover:border-brand-300 hover:bg-brand-50"
    >
      <span className="text-brand-600">{icon}</span>
      {label}
    </a>
  );
}
