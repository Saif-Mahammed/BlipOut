import { query } from "../src/db/pool.js";

const categories = [
  ["Grocery", "grocery", "🛒"],
  ["Dairy", "dairy", "🥛"],
  ["Produce", "produce", "🥬"],
  ["Snacks", "snacks", "🍿"],
  ["Beverages", "beverages", "🥤"],
  ["Bakery", "bakery", "🍞"],
  ["Personal Care", "personal-care", "🧴"],
  ["Household", "household", "🧹"],
  ["Frozen", "frozen", "🧊"],
  ["Ready to Cook", "ready-to-cook", "🍲"],
];

async function seedCategories() {
  for (const [name, slug, iconEmoji] of categories) {
    await query(
      `
        insert into categories (name, slug, icon_emoji, is_active)
        values ($1, $2, $3, true)
        on conflict (slug) do update
        set name = excluded.name,
            icon_emoji = excluded.icon_emoji,
            is_active = true
      `,
      [name, slug, iconEmoji],
    );
  }
}

seedCategories()
  .then(() => {
    console.log(`Seeded ${categories.length} product categories.`);
    process.exit(0);
  })
  .catch((error) => {
    console.error("Category seed failed.", error);
    process.exit(1);
  });
