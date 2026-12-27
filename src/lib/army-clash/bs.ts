class TimeLimitedCache {
    cache;
    tickDuration = 1;

    constructor() {
        this.cache = new Map();

        const tick = () => {
            const entries = this.cache.entries();
            for (const [key, item] of entries) {
                if (item.duration === 0) {
                    this.cache.delete(key);
                };

                this.cache.set(key, { value: item.value, duration: item.duration - this.tickDuration });
            }
        };

        setInterval(tick, this.tickDuration);
    }

    set(key: number, value: number, duration: number): boolean {
        const hasKey = this.cache.has(key);

        this.cache.set(key, {
            value, duration
        });

        return hasKey;
    }

    get(key: number): number {
        const hasKey = this.cache.has(key);

        return hasKey ? this.cache.get(key).value : -1;
    }

    count(): number {
        return this.cache.keys();
    }
}
