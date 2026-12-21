import { Connector, Media } from '@chili-publish/studio-connectors';
import type {
    CantoItem,
    CantoAlbum,
    CantoFolder,
    ContextOptions
} from './types';

export function formatData(
    results: any[],
    pageSize: number,
    baseFolderPath?: string,
    isFolder?: boolean
): Array<any> {
    let dataFormatted;
    // here -- need to sanitize returned relative paths on folders; if a baseFolderPath was supplied, need to remove that from the start of relative path
    if (isFolder) {
        dataFormatted = results
            .filter((d) => d.scheme == 'folder' || d.scheme == 'album')
            .map((d) => ({
                id: d.id,
                name: d.name,
                relativePath: d.namePath.match(new RegExp(`(?<=${baseFolderPath ?? ''}).*`, "gm"))[0],
                type: 1,
                metaData: {},
            })) as Array<any>;
    } else {
        dataFormatted = results.map((d) => ({
            id: d.id,
            name: d.name,
            relativePath: '/',
            type: 0,
            metaData: {},
        })) as Array<any>;
    }

    return dataFormatted;
}

export function buildMediaPage(
    contextOptions: ContextOptions,
    data: any[]
): Media.MediaPage {
    return {
        pageSize: contextOptions.pageSize,
        data: data,
        links: {
            nextPage: `${data.length < contextOptions.pageSize
                ? ''
                : contextOptions.startindex + 1
                }`,
        },
    };
}

export function buildSearchURL(
    keyword: string,
    tag: string,
    album: string,
    approved: boolean,
    pageSize: number,
    startIndex: number,
    runtime: Connector.ConnectorRuntimeContext
) {
    let url = `${runtime.options['baseURL']
        }/api/v1/search?scheme=image&limit=${pageSize}&start=${startIndex * pageSize
        }`;
    // Check if there's an album provided first, that changes the base endpoint
    if (album != '') {
        url = `${runtime.options['baseURL']
            }/api/v1/album/${album}?scheme=image&limit=${pageSize}&start=${startIndex * pageSize
            }`;
    }
    if (keyword != '') {
        url += `&keyword=${keyword}`;
    }
    if (tag != '') {
        url += `&tags=${tag}`;
    }
    if (approved) {
        url += `&approval=approved`;
    }

    return url;
}

export function toDictionary(
    obj: Record<string, any>
): Record<string, string | boolean> {
    const result: Record<string, string | boolean> = {};

    for (const [key, value] of Object.entries(obj)) {
        if (value === null || value === undefined) {
            result[key] = '';
        } else if (typeof value === 'boolean') {
            result[key] = value;
        } else if (Array.isArray(value)) {
            result[key] = value.join(',');
        } else if (value instanceof Date) {
            result[key] = value.toISOString();
        } else if (typeof value === 'object') {
            result[key] = JSON.stringify(value);
        } else if (
            typeof value === 'symbol' ||
            typeof value === 'bigint' ||
            typeof value === 'function'
        ) {
            result[key] = value.toString();
        } else {
            result[key] = String(value);
        }
    }

    return result;
}

export function checkQueryBeforeDownload(options: Connector.QueryOptions): boolean {
    return !options.collection && options.filter?.length === 1;
}

export function parseMetadata(data: any): Record<string, string | boolean> {
    return {
        owner: data.ownerName ?? '',
        resolution: data.dpi ?? '',
        approvalStatus: data.approvalStatus ?? '',
        width: data.width ?? '',
        height: data.height ?? '',
        ...toDictionary(data.default ?? {}),
        ...toDictionary(data.additional ?? {}),
    };
}