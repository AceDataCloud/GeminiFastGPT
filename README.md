# Ace Data Cloud Gemini for FastGPT

![Gemini](logo.png)

Use a service-scoped Ace Data Cloud application key for one confirmed Gemini request in a FastGPT workflow. **Gemini chat and image reference** accepts text and an optional public HTTPS image URL. **Gemini native text** uses the distinct `generateContent` API. This community integration is maintained by Ace Data Cloud and is not a Google endorsement. [API contract](https://docs.acedata.cloud/openapi/gemini.json)

## Quick start

1. Install the plugin and configure an application key that can use the desired Gemini API and model. [Applications](https://platform.acedata.cloud/console/applications)
2. Select an available Gemini text model, enter a prompt of up to 8000 characters, an optional system instruction, and an output-token limit. The chat tool optionally accepts one publicly accessible HTTPS image URL. The URL is sent to the API; do not include credentials in it.
3. Confirm the request may use credits and run once. Downstream nodes receive answer text, requested and (when returned) reported model, status, token counts, and trace ID. Status `length` means the output reached its limit.

Calls are stateless and non-streaming. Native `generateContent` is text-only in this release; neither tool supports function tools or multi-turn history. Image generation remains in the separate Nano Banana plugin. Model availability, access and billing depend on the application and current platform terms. After a timeout, check the original application request before retrying. [Privacy](PRIVACY.md)

## Development

Use Node.js 22+ and pnpm 10. Run `pnpm install --frozen-lockfile`, `pnpm test`, `pnpm run type-check`, `pnpm run build`, `pnpm run check`, and `pnpm run pack`. Tests use fixtures and make no paid requests. [Apache 2.0 license](LICENSE) · [Product artwork](https://cdn.acedata.cloud/psfx0g.jpg)
