import { getCollection } from 'astro:content';
import { createProjectDiscoveryIndex } from './project-discovery.mjs';

/** Keep artwork and navigation out of the bounded search index sent to readers. */
export async function publicProjects() {
	const entries = await getCollection('projectPages');
	const metadata = new Map(entries.map(({ id, data }) => [id, data]));
	const index = createProjectDiscoveryIndex(entries.map(({ id, data }) => ({
		id, title: data.title, description: data.description, publishedAt: data.pubDate, featuredOrder: data.featuredOrder
	})));
	return { index, metadata };
}
