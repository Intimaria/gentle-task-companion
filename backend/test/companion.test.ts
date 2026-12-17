import { describe, it, expect, afterEach, vi } from "vitest";
import {
  getRandomAnimal,
  isSupported,
  isSpecies,
  normalizeImageUrl,
  downloadImage,
  InvalidImageUrlError,
  ImageRejectedError,
  MAX_IMAGE_BYTES,
} from "../src/data/companion";

function imageResponse(bytes: number, contentType = "image/jpeg", headers: Record<string, string> = {}): Response {
  return new Response(new Uint8Array(bytes), { status: 200, headers: { "content-type": contentType, ...headers } });
}

describe("normalizeImageUrl (SSRF)", () => {
  it("accepts the real CDN hosts of each species", () => {
    expect(normalizeImageUrl("cat", "https://cdn2.thecatapi.com/images/a.jpg")).toBe("https://cdn2.thecatapi.com/images/a.jpg");
    expect(normalizeImageUrl("dog", "https://cdn4.thedogapi.com/images/b.jpg")).toBe("https://cdn4.thedogapi.com/images/b.jpg");
  });

  it("upgrades the capybara http URL to https", () => {
    expect(normalizeImageUrl("capybara", "http://api.capy.lol/v1/capybara/197")).toBe("https://api.capy.lol/v1/capybara/197");
  });

  it("rejects hosts outside the allowlist, including metadata and internal addresses", () => {
    for (const url of [
      "https://evil.example/x.jpg",
      "http://169.254.169.254/latest/meta-data/",
      "http://localhost:8000/",
      "https://cdn2.thecatapi.com.evil.example/x.jpg",
    ]) {
      expect(() => normalizeImageUrl("cat", url)).toThrow(InvalidImageUrlError);
    }
  });

  it("rejects a cat host used for a dog", () => {
    expect(() => normalizeImageUrl("dog", "https://cdn2.thecatapi.com/images/a.jpg")).toThrow(InvalidImageUrlError);
  });

  it("rejects capybara paths other than /v1/capybara/<number>", () => {
    expect(() => normalizeImageUrl("capybara", "https://api.capy.lol/v1/capybara?json=true")).toThrow(InvalidImageUrlError);
  });

  it("rejects credentials, ports, other schemes and garbage", () => {
    for (const url of [
      "https://user:pass@cdn2.thecatapi.com/a.jpg",
      "https://cdn2.thecatapi.com:8443/a.jpg",
      "file:///etc/passwd",
      "not a url",
    ]) {
      expect(() => normalizeImageUrl("cat", url)).toThrow(InvalidImageUrlError);
    }
  });
});

describe("downloadImage (SSRF)", () => {
  it("downloads an allowed image without following redirects and with a timeout", async () => {
    const fetchMock = vi.fn(async () => imageResponse(1024));
    vi.stubGlobal("fetch", fetchMock);
    const { body, contentType } = await downloadImage("https://cdn2.thecatapi.com/images/a.jpg");
    expect(body.byteLength).toBe(1024);
    expect(contentType).toBe("image/jpeg");
    const init = (fetchMock.mock.calls[0] as unknown[])[1] as RequestInit;
    expect(init.redirect).toBe("error");
    expect(init.signal).toBeInstanceOf(AbortSignal);
  });

  it("rejects a response that is not an image", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => imageResponse(10, "text/html")));
    await expect(downloadImage("https://cdn2.thecatapi.com/images/a.jpg")).rejects.toThrow(ImageRejectedError);
  });

  it("rejects a declared size over the limit", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => imageResponse(10, "image/png", { "content-length": String(MAX_IMAGE_BYTES + 1) })));
    await expect(downloadImage("https://cdn2.thecatapi.com/images/a.png")).rejects.toThrow("image too large");
  });

  it("rejects a body over the limit while reading it", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => imageResponse(MAX_IMAGE_BYTES + 1)));
    await expect(downloadImage("https://cdn2.thecatapi.com/images/a.jpg")).rejects.toThrow("image too large");
  });

  it("throws when the image host responds with an error status", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(null, { status: 404 })));
    await expect(downloadImage("https://cdn2.thecatapi.com/images/a.jpg")).rejects.toThrow("fetch image responded 404");
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("getRandomAnimal", () => {
  it("returns a cat image from the cat API shape", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({
        ok: true,
        json: async () => [{ url: "https://cdn2.thecatapi.com/images/abc.jpg" }],
      })),
    );
    const result = await getRandomAnimal("cat");
    expect(result).toEqual({ species: "cat", url: "https://cdn2.thecatapi.com/images/abc.jpg" });
  });

  it("returns a capybara image upgraded to https", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({
        ok: true,
        json: async () => ({ data: { url: "http://api.capy.lol/v1/capybara/197" } }),
      })),
    );
    const result = await getRandomAnimal("capybara");
    expect(result).toEqual({ species: "capybara", url: "https://api.capy.lol/v1/capybara/197" });
  });

  it("throws when the API returns an image from a host that is not allowed", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({ ok: true, json: async () => [{ url: "https://evil.example/x.jpg" }] })),
    );
    await expect(getRandomAnimal("cat")).rejects.toThrow(InvalidImageUrlError);
  });

  it("throws when the external API responds with a non-ok status", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({ ok: false, status: 503 })),
    );
    await expect(getRandomAnimal("dog")).rejects.toThrow("animal API responded 503");
  });

  it("throws for unsupported species", async () => {
    await expect(getRandomAnimal("dragon")).rejects.toThrow("unsupported species: dragon");
  });
});

describe("isSupported", () => {
  it("returns false for bird (no API key configured)", () => {
    expect(isSupported("bird")).toBe(false);
  });

  it("returns true for cat, dog, capybara", () => {
    expect(isSupported("cat")).toBe(true);
    expect(isSupported("dog")).toBe(true);
    expect(isSupported("capybara")).toBe(true);
  });
});

describe("isSpecies", () => {
  it("returns false for unknown strings like frog", () => {
    expect(isSpecies("frog")).toBe(false);
  });

  it("returns true for the four known species", () => {
    expect(isSpecies("cat")).toBe(true);
    expect(isSpecies("dog")).toBe(true);
    expect(isSpecies("capybara")).toBe(true);
    expect(isSpecies("bird")).toBe(true);
  });
});
