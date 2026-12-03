export async function fetchBlob(url: string): Promise<Blob> {
	const response = await fetch(url);
	if (!response.ok) throw new Error(`Request failed with status ${response.status}`);
	return response.blob();
}
