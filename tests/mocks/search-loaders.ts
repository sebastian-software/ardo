// Tests mock complete records, which site search loads without text shards.
export default {
  "": async () => {
    const { default: docs } = await import("virtual:ardo/search-index")
    return { default: docs }
  },
}
