export class ConnectionManager {
  private readonly _localAddress: string;
  private readonly _publicAddress: string;

  constructor(localAddress: string, publicAddress: string) {
    this._localAddress = localAddress;
    this._publicAddress = publicAddress;
  }

  public async getOptimalServerUrl(): Promise<string | null> {
    if (await this.isServerReachable(this._localAddress)) {
      return this._localAddress;
    }
    return (await this.isServerReachable(this._publicAddress)) ? this._publicAddress : null;
  }

  public async isServerReachable(url: string): Promise<boolean> {
    try {
      // utilisation d'un AbortController pour gérer le timeout
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), url === this._localAddress ? 1000 : 3000);

      try {
        // Tentative de connexion
        const response = await fetch(url, {
          method: 'HEAD',
          signal: controller.signal,
        });

        // Si on arrive ici, la connexion a réussi
        clearTimeout(timeoutId);
        return ![502, 503, 504].includes(response.status);
      } catch (error) {
        clearTimeout(timeoutId);

        // Si l'erreur est due à notre propre abort, le serveur n'est pas atteignable dans le délai
        if (error instanceof DOMException && error.name === 'AbortError') {
          console.log(`Connection timed out for ${url}`);
          return false;
        }

        // Pour les autres erreurs, on suppose également que le serveur n'est pas atteignable
        throw error;
      }
    } catch (error) {
      console.log(`Connection test failed: ${error instanceof Error ? error.message : String(error)}`);
      return false;
    }
  }
}
