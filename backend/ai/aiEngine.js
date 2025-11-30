import { pipeline } from "@xenova/transformers";

let embedder = null;

export async function loadModel() {
    if (!embedder) {
        embedder = await pipeline(
            "feature-extraction",
            "Xenova/all-MiniLM-L6-v2" // 80MB embedding model
        );
    }
    return embedder;
}

export async function embedText(text) {
    const extractor = await loadModel();
    const result = await extractor(text, { pooling: "mean", normalize: true });
    return result.data;
}
