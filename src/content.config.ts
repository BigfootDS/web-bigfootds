import { glob } from 'astro/loaders';
import { defineCollection } from 'astro:content';
import { z } from 'astro/zod';

const projectPages = defineCollection({
	// Project presentation remains website-owned; News comes from MS-News.
	loader: glob({ base: './src/content/projects', pattern: '**/*.{md,mdx}' }),
	// Type-check frontmatter using a schema
	schema: z.object({
		title: z.string(),
		section: z.enum(["Games", "Software", "Libraries and packages"]),
		purpose: z.string().min(1),
		links: z.array(z.object({ label: z.string(), href: z.url({ protocol: /^https$/ }) })).default([]),
		description: z.string(),
		// Transform string to Date object
		pubDate: z.coerce.date().optional(),
		updatedDate: z.coerce.date().optional(),
		heroImage: z.string().optional(),
		featuredOrder: z.number().int().min(1).max(12).optional(),
	}),
});

export const collections = { projectPages };
