// THINGS TO IMPROVE:
//  - set up to work with authCode authentication (something with how contextOptions is used/initialized, should have a version "fixing" this somewhere)
//  - better runtime error logging
//  - hide general debug logging behind runtime option
//    - note: shouldn't attach to error logging, that should always be enabled. Just things like logging fetched asset IDs, preview types, etc.

// THINGS TO ADD:
//  - option to reference assets by path, not just IDs
//  - option to set album/folder filters with paths, not just IDs

import { Connector, Media } from '@chili-publish/studio-connectors';
import { tryGetImage } from './lib/download';
import { searchByPath, getPathContents } from './lib/search';
import { formatData, buildMediaPage, toDictionary, checkQueryBeforeDownload, parseMetadata, buildSearchURL } from './lib/utils';
import type {
  CantoItem,
  CantoAlbum,
  CantoFolder,
  ContextOptions
} from './lib/types';

// Could I get away with having the library tree be a global object that builds once on initialization? Could be worth trying
export default class MyConnector implements Media.MediaConnector {
  private runtime: Connector.ConnectorRuntimeContext;

  constructor(runtime: Connector.ConnectorRuntimeContext) {
    this.runtime = runtime;
  }

  async query(
    options: Connector.QueryOptions,
    context: Connector.Dictionary
  ): Promise<Media.MediaPage> {
    // Gracefully handle scenarios where filter is null
    if (!options.filter) {
      return {
        pageSize: 0,
        data: [
          {
            id: '',
            name: '',
            relativePath: '',
            type: 0,
            extension: '',
            metaData: {},
          },
        ],
        links: {
          nextPage: '',
        },
      };
    }
    // Hold context options
    const contextOptions = {
      startindex: Number(options.pageToken) || 0,
      pageSize: options.pageSize || 0,
      filter: options.filter[0] ?? '',
      collection: options.collection ?? null,
      query: context['query'] ?? '',
      tagFilter: context['tagFilter'] ?? '',
      albumFilter: context['albumFilter'] ?? '',
      folderView: context['folderView'] ?? false,
      approved: context['approved'] ?? false,
      baseFolderPath: context['baseFolderPath'] ?? ''
    } as ContextOptions;

    this.runtime.logError("BASE COLLECTION: " + contextOptions.collection);
    this.runtime.logError("CURRENT FILTER: " + contextOptions.filter);
    // append base folder path to start of collection
    // contextOptions.collection = contextOptions.baseFolderPath + contextOptions.collection;
    // query before download check
    if (checkQueryBeforeDownload(options)) {
      return this.handleQueryBeforeDownload(contextOptions);
    }

    // Filter query (left-hand panel)
    if (contextOptions.filter != '') {
      return this.handleFilterQuery(contextOptions);
    }

    // Folder browsing
    if (contextOptions.folderView) {
      return this.handleFolderBrowsing(contextOptions);
    }

    // Search query
    return this.handleSearchQuery(contextOptions);
  }
  async detail(
    id: string,
    context: Connector.Dictionary
  ): Promise<Media.MediaDetail> {
    const url = `${this.runtime.options['baseURL']}/api/v1/image/${id}`;
    const resp = await this.runtime.fetch(url, {
      method: 'GET',
    });

    if (!resp.ok) {
      throw new ConnectorHttpError(
        resp.status,
        `Canto: Detail failed ${resp.status} - ${resp.statusText}`
      );
    }
    const data = JSON.parse(resp.text);

    return {
      id: data.id,
      name: data.name,
      relativePath: '',
      type: 0,
      metaData: parseMetadata(data),
      width: Number(data.width),
      height: Number(data.height),
    };
  }

  async download(
    id: string,
    previewType: Media.DownloadType,
    intent: Media.DownloadIntent,
    context: Connector.Dictionary
  ): Promise<Connector.ArrayBufferPointer> {
    const url = `${this.runtime.options['baseURL']}/api/v1/image/${id}`;
    const resp = await this.runtime.fetch(url, {
      method: 'GET',
    });

    if (!resp.ok) {
      throw new ConnectorHttpError(
        resp.status,
        `Canto: Download failed ${resp.status} - ${resp.statusText}`
      );
    }

    const data = JSON.parse(resp.text);
    const fileType = data.metadata?.['File Type Extension'] ?? "jpg";
    if (data.approvalStatus != 'Approved' && context['failNotApproved']) {
      throw new Error('Image not approved');
    }

    return await tryGetImage(id, fileType, previewType, this.runtime);
  }

  getConfigurationOptions(): Connector.ConnectorConfigValue[] | null {
    return [
      {
        name: 'folderView',
        displayName: 'Folder view (keyword and tag will be ignored)',
        type: 'boolean',
      },
      {
        name: 'baseFolderPath',
        displayName: 'Base folder path (only used with folder browsing and in actions)',
        type: 'text'
      },
      {
        name: 'query',
        displayName: 'Keyword filter',
        type: 'text',
      },
      {
        name: 'tagFilter',
        displayName: 'Tag filter',
        type: 'text',
      },
      {
        name: 'albumFilter',
        displayName: 'Album filter',
        type: 'text',
      },
      {
        name: 'approved',
        displayName: 'Only show approved',
        type: 'boolean',
      },
      {
        name: 'failNotApproved',
        displayName: 'Fail loading and output if not approved',
        type: 'boolean',
      },
    ];
  }
  getCapabilities(): Media.MediaConnectorCapabilities {
    return {
      query: true,
      detail: true,
      filtering: true,
      metadata: true,
    };
  }
  // custom functions


  async handleQueryBeforeDownload(
    contextOptions: ContextOptions
  ): Promise<Media.MediaPage> {
    // Value could be 
    const regex = /[a-zA-Z0-9]{26}/gm;
    let id = contextOptions.filter;
    if (!id.match(regex)) {
      const idFromName = await searchByPath(contextOptions['baseFolderPath'] + id, null, 0, this.runtime);
      if (!idFromName) {
        throw new ConnectorHttpError(
          500,
          `Canto: Could not find asset by path ${id}`
        );
      }
      id = idFromName;
    }
    const url = `${this.runtime.options['baseURL']}/api/v1/image/${id}`;
    const resp = await this.runtime.fetch(url, {
      method: 'GET',
    });

    if (!resp.ok) {
      throw new ConnectorHttpError(
        resp.status,
        `Canto: Query failed ${resp.status} - ${resp.statusText}`
      );
    }

    const data = JSON.parse(resp.text);

    // For now, doesn't use buildMediaPage, as this is its own unique case
    return {
      pageSize: contextOptions.pageSize,
      data: [
        {
          id: id,
          name: data.name,
          relativePath: '',
          type: 0,
          extension: data.default?.['Content Type'].split('/')[1],
          metaData: parseMetadata(data),
        },
      ],
      links: {
        nextPage: '',
      },
    };
  }

  // This can and should be simplified
  //  - No need for the ".." folder as a back button, that's built in
  //    - Handled in formatData in ./utils

  async handleFolderBrowsing(
    contextOptions: ContextOptions
  ): Promise<Media.MediaPage> {
    // Check if a base folder path was supplied
    const fullPath = contextOptions.baseFolderPath + (contextOptions.collection ?? '/')
    this.runtime.logError(`!!!DEBUG!!!\n\tfolder browse current path: ${fullPath}`);

    const search = await getPathContents(fullPath, null, 0, this.runtime);
    // const [_, ...pathParts] = fullPath.split(
    //   '/'
    // ) as string[];

    // if (pathParts == null) {
    //   throw new Error('pathParts was null');
    //   // super rare with behavior - not sure is possible, but do something about it
    // }

    // const pathPartsClean = pathParts.filter((s) => s).filter((s) => s != '..');
    // this.runtime.logError("PATH PARTS: " + JSON.stringify(pathParts));

    // just assume that `pathPartsClean` is literally just a nicer, cleaner version of path parts (string array, path split on '/')
    // const currentCantoItem = await this.getCurrentCantoItem(pathPartsClean);
    // const previousPath =
    //   currentCantoItem.namePath == '/'
    //     ? null
    //     : currentCantoItem.namePath.replace(currentCantoItem.name, '/');

    return currentCantoItem.scheme == 'folder'
      ? buildMediaPage(
        contextOptions,
        formatData(
          currentCantoItem.children,
          contextOptions.pageSize,
          contextOptions.baseFolderPath,
          true
        )
      )
      : this.handleSearchAlbum(contextOptions, currentCantoItem);
  }

  // This should be unnecessary now; I'm pretty sure what this is doing is the same thing I do in the standalone search library now, just in a different way
  async getCurrentCantoItem(pathParts: Array<string>): Promise<CantoItem> {
    // I *think* this is all more or less covered by what I've done in `search.ts`. I'd argue
    this.runtime.logError('getCurrentCantoItem');
    // this is getting the *entire* library tree... probably don't need to do allat
    // oooooooor we should actually do the checks for is a base path is set or not here?
    let url = `${this.runtime.options['baseURL']}/api/v1/tree?sortBy=scheme&sortDirection=ascending&layer=-1`;
    const resp = await this.runtime.fetch(url, {
      method: 'GET',
    });

    if (!resp.ok) {
      throw new ConnectorHttpError(
        resp.status,
        `Canto: Query failed ${resp.status} - ${resp.statusText}`
      );
    }

    const rootCantoItems = JSON.parse(resp.text).results as CantoItem[];
    // So: this is silly, because just setting `layer` as `1` in the tree call would give you this alredy
    const toplevelFolder: CantoFolder = {
      children: rootCantoItems,
      id: '',
      idPath: '/',
      namePath: '/',
      name: '/',
      scheme: 'folder',
      size: rootCantoItems.length,
    };

    // find out what this is actually doing? Lotta ts errors, this is from Sean I think (which means: almost certainly AI slop to some extent :smile:)
    return pathParts.reduce(
      (currentCantoFolder: CantoFolder, pathPart: string, index) => {
        const matchCantoItem = currentCantoFolder.children
          .filter((item) => item.scheme == 'folder' || item.scheme == 'album')
          .find((item) => item.name == pathPart);

        if (!matchCantoItem)
          throw new Error(
            `Could not find item with name: ${pathPart} on ${pathParts.join(
              '/'
            )}`
          );

        if (pathParts.length == index + 1) return matchCantoItem;

        if (matchCantoItem.scheme == 'album')
          throw new Error(
            `Expecting folder but got album at ${pathPart} path on ${pathParts.join(
              '/'
            )}`
          );

        return matchCantoItem;
      },
      toplevelFolder
    );
  }

  async handleSearchAlbum(
    contextOptions: ContextOptions,
    cantoAlbum: CantoAlbum
  ): Promise<Media.MediaPage> {
    let url = buildSearchURL(
      '',
      '',
      cantoAlbum.id,
      false,
      contextOptions.pageSize,
      contextOptions.startindex,
      this.runtime
    );

    const resp = await this.runtime.fetch(url, {
      method: 'GET',
    });

    if (resp.ok) {
      this.runtime.logError(JSON.parse(resp.text));

      const imagesFound = JSON.parse(resp.text).results;

      const dataFormatted = formatData(
        imagesFound ?? [],
        contextOptions.pageSize
      );

      return buildMediaPage(contextOptions, dataFormatted);
    }

    throw new ConnectorHttpError(
      resp.status,
      `Canto: Query failed ${resp.status} - ${resp.statusText}`
    );
  }

  async handleSearchQuery(
    contextOptions: ContextOptions
  ): Promise<Media.MediaPage> {
    const albums = (contextOptions.albumFilter as string).split('&');
    let dataFormatted: any[] = [];

    for (let i = 0; i < albums.length; i++) {
      let url = buildSearchURL(
        contextOptions.query as string,
        contextOptions.tagFilter as string,
        albums[i].trim(),
        contextOptions.approved as boolean,
        contextOptions.pageSize,
        contextOptions.startindex,
        this.runtime
      );
      const resp = await this.runtime.fetch(url, {
        method: 'GET',
      });

      if (resp.ok) {
        const data = JSON.parse(resp.text).results;
        if (data) {
          dataFormatted = dataFormatted.concat(
            formatData(data, contextOptions.pageSize)
          );
        }
      } else {
        throw new ConnectorHttpError(
          resp.status,
          `Canto: Query failed ${resp.status} - ${resp.statusText}`
        );
      }
    }
    return buildMediaPage(contextOptions, dataFormatted);
  }

  async handleFilterQuery(
    contextOptions: ContextOptions
  ): Promise<Media.MediaPage> {
    let url = buildSearchURL(
      contextOptions.filter as string,
      contextOptions.tagFilter as string,
      contextOptions.albumFilter as string,
      contextOptions.approved as boolean,
      contextOptions.pageSize,
      contextOptions.startindex,
      this.runtime
    );
    const resp = await this.runtime.fetch(url, {
      method: 'GET',
    });

    if (resp.ok) {
      const data = JSON.parse(resp.text).results;
      const dataFormatted = formatData(data, contextOptions.pageSize);
      return buildMediaPage(contextOptions, dataFormatted);
    }
    throw new ConnectorHttpError(
      resp.status,
      `Canto: Query failed ${resp.status} - ${resp.statusText}`
    );
  }
}
