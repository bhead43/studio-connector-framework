import { Connector } from '@chili-publish/studio-connectors';
import type {
    CantoItem
} from './types';

// Right now: this requests the Canto env tree level one layer at a time.
//  The idea behind that is that getting the entire environment tree from the root has potential to be a HUGE repsonse,
//  I figured the safer approach would be to fetch the endpoint more often, but have just the response info needed for each
//  layer search.
//
// There's two problems with this, though:
//  1. The connector framework itself spaces out every fetch, no concurrent requests. Each extra fetch adds a fairly substantial
//      amount of time
//  2. In theory, this also makes it more likely the engine gets rate limited by Canto's API (though I don't know how realistic
//      a concern that really is)
//
// The "naive" solution, then, would be to fetch the entire tree on the initial search loop. Then we keep passing the single response
//  down. Logic should be more or less the same, just not getting the JSON to search from repeated fetches anymore. Also, my
//  concerns about the size of the response might be invalid anyway; Sean's original `getCurrentCantoItem` helper does exactly this.
export async function searchByPath(searchPath: string, currentFolder: any, layer: number, runtime: Connector.ConnectorRuntimeContext): Promise<any> {
    const currentSearch = searchPath.split('/')[layer];
    let currentMatch;
    // First search is always a root level
    if (!currentFolder) {
        currentMatch = await searchRoot(currentSearch, runtime);
    }
    else if (currentFolder.scheme === "folder") {
        currentMatch = searchFolder(currentSearch, currentFolder.children);
    }
    else if (currentFolder.scheme === "album") {
        currentMatch = await searchAlbum(currentSearch, currentFolder.id, 0, runtime);
    }
    layer += 1;
    if (!currentMatch) {
        throw new Error(
            `Canto - No item with name \"${currentSearch}\" found in ${searchPath.split(currentSearch)[0]}`
        );
    }
    if (currentMatch.scheme === "image") {
        return currentMatch.id;
    } else {
        return searchByPath(searchPath, currentMatch, layer, runtime);
    }
}

export async function getPathContents(searchPath: string, currentFolder: any, layer: number, runtime: Connector.ConnectorRuntimeContext): Promise<any> {
    const currentSearch = searchPath.split('/')[layer];
    let currentMatch;
    // First search is always a root level
    if (!currentFolder) {
        currentMatch = await searchRoot(currentSearch, runtime);
    }
    // From here: need to make the base return case be when the layer == length of the path? Or length - 1?
    else if (currentFolder.scheme === "folder") {
        currentMatch = searchFolder(currentSearch, currentFolder.children);
    }
    else if (currentFolder.scheme === "album") {
        currentMatch = await searchAlbum(currentSearch, currentFolder.id, 0, runtime);
    }
    layer += 1;
    if (!currentMatch) {
        throw new Error(
            `Canto - No item with name \"${currentSearch}\" found in ${searchPath.split(currentSearch)[0]}`
        )
    }
    if (layer >= searchPath.split('/').length) {
        return currentMatch;
    } else {
        return searchByPath(searchPath, currentMatch, layer, runtime);
    }
}

// REST endpoints
async function getFullTree(runtime: Connector.ConnectorRuntimeContext): Promise<any> {
    const url = `${runtime.options['baseURL']}/api/v1/tree?sortBy=time&sortDirection=ascending&layer=-1`;
    const tree = await runtime.fetch(url, { method: 'GET' });
    if (tree.ok) {
        return JSON.parse(tree.text);
    }
    throw new ConnectorHttpError(
        tree.status,
        `Canto: Get library tree failed: ${tree.status} - ${tree.statusText}`
    );
}

// obsolete
async function getSubTree(folder: string, runtime: Connector.ConnectorRuntimeContext) {
    const url = `${runtime.options['baseURL']}/api/v1/tree/${folder}?sortBy=time&sortDirection=ascending&layer=1`;
    const tree = await runtime.fetch(url, { method: 'GET' });
    if (tree.ok) {
        return JSON.parse(tree.text);
    }
    throw new ConnectorHttpError(
        tree.status,
        `Canto: Get library subtree failed: ${tree.status} - ${tree.statusText}`
    );
}

async function getAlbumContents(album: string, start: number, runtime: Connector.ConnectorRuntimeContext): Promise<any> {
    const url = `${runtime.options['baseURL']}/api/v1/album/${album}?sortBy=time&sortDirection=ascending&start=${start}&limit=100`;
    const tree = await runtime.fetch(url, { method: 'GET' });
    if (tree.ok) {
        return JSON.parse(tree.text);
    }
    throw new ConnectorHttpError(
        tree.status,
        `Canto: Get album contents failed: ${tree.status} - ${tree.statusText}`
    );
}

function findMatch(search: string, results: any) {
    const match = results.find((entry: any) => entry.name.toLowerCase() === search.toLowerCase());
    return match ?
        {
            "name": match.name,
            "id": match.id,
            "children": match.children ?? null,
            "scheme": match.scheme
        } : undefined;
}

async function searchRoot(search: string, runtime: Connector.ConnectorRuntimeContext) {
    const tree = await getFullTree(runtime);
    const match = findMatch(search, tree.results);
    if (!match) {
        return undefined;
    }
    return match;
}

function searchFolder(search: string, folder: any[]) {
    const match = findMatch(search, folder);
    if (!match) {
        return undefined;
    }
    return match;
}

async function searchAlbum(search: string, album: string, start: number, runtime: Connector.ConnectorRuntimeContext): Promise<any>{
    const albumContents = await getAlbumContents(album, 0, runtime);
    const hasNextPage = albumContents.found - start > 1 ? true : false;

    const match = findMatch(search, albumContents.results);
    if (!match) {
        return hasNextPage ? searchAlbum(search, album, start + 100, runtime) : undefined;
    }
    return match;
}