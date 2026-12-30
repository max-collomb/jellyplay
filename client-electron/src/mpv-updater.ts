import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createWriteStream } from 'node:fs';
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { promisify } from 'node:util';
import axios from 'axios';

const run = promisify(execFile);
const delay = 72 * 3600_000;
const checkInterval = 7 * 24 * 3600_000;
const repo = 'https://github.com/shinchiro/mpv-winbuild-cmake/releases/download/';
interface Release {
  draft: boolean;
  prerelease: boolean;
  published_at: string;
  assets: { name: string; browser_download_url: string; digest: string; size: number }[];
}

/**
 * Sélectionne les archives Windows x64 standard publiées depuis strictement
 * plus de 72 heures et les trie de la plus récente à la plus ancienne.
 * @param now Instant de référence en millisecondes depuis l’époque Unix.
 */
export function eligible(releases: Release[], now: number) {
  return releases
    .flatMap((release) => {
      const published = Date.parse(release.published_at);
      if (release.draft || release.prerelease || !(published < now - delay)) return [];
      // Le nom exact de la variante exclut notamment les builds v3 et les kits de développement.
      const asset = release.assets.find(
        (a) =>
          /^mpv-x86_64-\d{8}-git-[a-f0-9]+\.7z$/.test(a.name) &&
          a.browser_download_url.startsWith(repo) &&
          /^sha256:[a-f0-9]{64}$/.test(a.digest),
      );
      return asset ? [{ published, ...asset }] : [];
    })
    .sort((a, b) => b.published - a.published);
}

/** Parcourt les pages GitHub jusqu’à trouver une version admissible ou épuiser la liste. */
async function latest() {
  const now = Date.now();
  for (let page = 1; ; page++) {
    const { data } = await axios.get<Release[]>('https://api.github.com/repos/shinchiro/mpv-winbuild-cmake/releases', {
      params: { page, per_page: 30 },
      timeout: 15000,
    });
    const [candidate] = eligible(data, now);
    if (candidate) return candidate;
    if (data.length < 30) throw new Error('Aucune version compatible publiée depuis plus de 72 heures.');
  }
}

type Progress = (message: string) => void;
/** Gère les versions locales de mpv indépendamment de la configuration utilisateur. */
export class MpvUpdater {
  /**
   * @param root Dossier mpv du profil Electron.
   * @param extractor Chemin de l’exécutable 7-Zip fourni avec le client.
   */
  constructor(
    private root: string,
    private extractor: string,
  ) {}
  /** Résout un sous-dossier du répertoire mpv du profil. */
  private dir(name: string) {
    return join(this.root, name);
  }
  /** Chemin du lecteur actif à transmettre au processus de lecture. */
  get executable() {
    return join(this.dir('current'), 'mpv.exe');
  }

  async pendingVersion(active: number) {
    const pending = await this.version('pending');
    return pending > active ? pending : 0;
  }

  /** Vérifie que mpv démarre en moins de dix secondes sans charger les réglages utilisateur. */
  private async verify(dir: string) {
    await run(join(dir, 'mpv.exe'), ['--no-config', '--version'], { windowsHide: true, timeout: 10000 });
  }

  /**
   * Renvoie la date de publication en millisecondes depuis l’époque Unix.
   * La valeur 0 indique que les métadonnées ou le lecteur sont inutilisables.
   */
  private async version(name: string): Promise<number> {
    try {
      const dir = this.dir(name);
      const { published } = JSON.parse(await readFile(join(dir, 'version.json'), 'utf8'));
      if (!Number.isFinite(published) || published <= 0) return 0;
      await this.verify(dir);
      return published;
    } catch {
      return 0;
    }
  }

  /**
   * Active la version en attente si elle est plus récente que le lecteur local.
   * @returns La date de publication de la version active, ou 0 si une installation est nécessaire.
   */
  async activate() {
    const current = this.dir('current');
    const backup = this.dir('backup');
    const pending = this.dir('pending');
    let active = await this.version('current');
    // Une interruption entre les deux renommages peut avoir laissé uniquement la sauvegarde.
    if (!active && (await this.version('backup'))) {
      await rm(current, { recursive: true, force: true });
      await rename(backup, current);
      active = await this.version('current');
    }
    const next = await this.pendingVersion(active);
    if (next <= active) return active;
    let backedUp = false;
    let moved = false;
    try {
      if (active) {
        await rm(backup, { recursive: true, force: true });
        // Déplacer le dossier entier pour conserver le lecteur et son version.json ensemble.
        await rename(current, backup);
        backedUp = true;
      } else {
        await rm(current, { recursive: true, force: true });
      }
      await rename(pending, current);
      moved = true;
      await this.verify(current);
    } catch (error) {
      console.warn('Activation mpv', error);
      // Annuler uniquement les déplacements effectués et permettre une nouvelle tentative.
      if (moved) await rename(current, pending);
      if (backedUp) await rename(backup, current);
      return this.version('current');
    }
    // Un échec de sauvegarde du calendrier n’invalide pas le lecteur vérifié.
    await this.saveSchedule({ updatedAt: Date.now() }).catch((error) => console.warn('Calendrier mpv', error));
    return next;
  }

  /** Conserve les dates avec la version active pour les restaurer avec sa sauvegarde. */
  private async saveSchedule(schedule: { updatedAt?: number; checkedAt?: number }) {
    const file = join(this.dir('current'), 'schedule.json');
    await writeFile(`${file}.tmp`, JSON.stringify(schedule));
    await rename(`${file}.tmp`, file);
  }

  /** Autorise une recherche après plus de sept jours, même si la précédente n’a trouvé aucune nouveauté. */
  private async beginWeeklyCheck() {
    let updatedAt: number | undefined;
    let checkedAt: number | undefined;
    try {
      ({ updatedAt, checkedAt } = JSON.parse(await readFile(join(this.dir('current'), 'schedule.json'), 'utf8')));
    } catch {
      // Une installation antérieure à ce suivi peut être vérifiée immédiatement.
    }
    const now = Date.now();
    if ([updatedAt, checkedAt].some((date) => Number.isFinite(date) && date <= now && now - date <= checkInterval))
      return false;
    // Compter aussi les tentatives hors ligne pour limiter les requêtes à une par semaine.
    await this.saveSchedule({ updatedAt, checkedAt: now });
    return true;
  }

  /**
   * Télécharge et valide une nouvelle version dans pending sans modifier le lecteur actif.
   * @param active Date de publication du lecteur actif en millisecondes, ou 0 à la première installation.
   * @param progress Reçoit les messages affichés pendant l’installation initiale.
   * @param manual Ignore uniquement la limite hebdomadaire.
   */
  async check(active: number, progress: Progress = () => {}, manual = false) {
    // La première installation et ses tentatives manuelles restent toujours possibles.
    if (active && !manual && !(await this.beginWeeklyCheck())) return;
    const temp = this.dir('download');
    const extracted = join(temp, 'player');
    const archive = join(temp, 'mpv.7z');
    await rm(temp, { recursive: true, force: true });
    progress('Recherche de mpv…');
    const asset = await latest();
    if (asset.published <= active || asset.published <= (await this.version('pending'))) return;
    await mkdir(extracted, { recursive: true });
    try {
      progress('Téléchargement de mpv…');
      const response = await axios.get(asset.browser_download_url, {
        responseType: 'stream',
        timeout: 30000,
        onDownloadProgress: ({ loaded }) =>
          progress(`Téléchargement de mpv — ${Math.floor((100 * loaded) / asset.size)} %`),
      });
      // Calculer l’empreinte au fil du téléchargement et la vérifier avant toute extraction.
      const hash = createHash('sha256');
      response.data.on('data', (chunk: Buffer) => hash.update(chunk));
      await pipeline(response.data, createWriteStream(archive));
      if (`sha256:${hash.digest('hex')}` !== asset.digest) throw new Error('Empreinte SHA-256 incorrecte.');
      progress('Installation de mpv…');
      await run(this.extractor, ['x', '-y', `-o${extracted}`, archive], { windowsHide: true, timeout: 120000 });
      await this.verify(extracted);
      await writeFile(join(extracted, 'version.json'), JSON.stringify(asset));
      const pending = this.dir('pending');
      await rm(pending, { recursive: true, force: true });
      // Seul un dossier complet et vérifié peut être activé au prochain démarrage.
      await rename(extracted, pending);
    } finally {
      await rm(temp, { recursive: true, force: true });
    }
  }
}
