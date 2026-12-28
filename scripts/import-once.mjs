if (process.env.NEWSBEAT_RSS_IMPORT && process.env.VERCEL_ENV === "production") {
  const { publishOnce } = await import("./import-reporting.mjs");
  const result = await publishOnce(process.env);
  if (result) console.log("Newsbeat RSS import", result);
}
