export class UrlPool {
    private readonly urls = new Map<string, string>();
    private readonly opening = new Map<string, Promise<string>>();
    private readonly retired = new Set<string>();

    constructor(
        private readonly limit: number,
        private readonly release: (url: string) => void = (url) => URL.revokeObjectURL(url)
    ) {}

    async open(name: string, create: () => Promise<string>): Promise<string> {
        const known = this.urls.get(name);
        if (known) {
            this.keep(name, known);
            return known;
        }
        let job = this.opening.get(name);
        if (!job) {
            job = create().then((url) => {
                this.keep(name, url);
                return url;
            });
            this.opening.set(name, job);
            const settle = () => this.opening.delete(name);
            job.then(settle, settle);
        }
        return job;
    }

    drop(name: string): void {
        const url = this.urls.get(name);
        this.urls.delete(name);
        if (!url) return;
        this.retired.add(url);
        this.release(url);
    }

    isRetired(url: string): boolean {
        return this.retired.has(url);
    }

    private keep(name: string, url: string): void {
        this.retired.delete(url);
        this.urls.delete(name);
        this.urls.set(name, url);
        for (const old of this.urls.keys()) {
            if (this.urls.size <= this.limit) return;
            this.drop(old);
        }
    }
}
