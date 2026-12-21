export type CantoItem = CantoFolder | CantoAlbum;

export type CantoFolder = {
  id: string;
  idPath: string;
  name: string;
  namePath: string;
  scheme: 'folder';
  size: number;
  children: CantoItem[];
};

export type CantoAlbum = {
  id: string;
  idPath: string;
  name: string;
  namePath: string;
  size: number;
  scheme: 'album';
};

export type ContextOptions = {
  startindex: number;
  pageSize: number;
  filter: string;
  collection: any;
  query: string;
  tagFilter: string;
  albumFilter: string;
  folderView: boolean;
  approved: boolean;
  baseFolderPath: string;
};