import { Connector } from '@chili-publish/studio-connectors';

export async function tryGetImage(id: string, fileExtension: string, previewType: string, runtime: Connector.ConnectorRuntimeContext) {
    let url;
    switch (previewType) {
        case 'thumbnail': {
            url = `${runtime.options['baseURL']}/api_binary/v1/image/${id}/preview/240`;
            break;
        }
        case 'mediumres': {
            url = `${runtime.options['baseURL']}/api_binary/v1/image/${id}/preview/400`;
            break;
        }
        case 'highres': {
            url = `${runtime.options['baseURL']}/api_binary/v1/image/${id}/preview/2000`;
            break;
        }
        case 'fullres': {
            url = fileExtension === "jpg"
                ? `${runtime.options['baseURL']}/api_binary/v1/image/${id}/HighJPG`
                : `${runtime.options['baseURL']}/api_binary/v1/image/${id}/PNG`;
            break;
        }
        case 'original': {
            url = `${runtime.options['baseURL']}/api_binary/v1/image/${id}`;
            break;
        }
        default: {
            url = `${runtime.options['baseURL']}/api_binary/v1/image/${id}/preview/240`;
            break;
        }
    }

    try {
        const image = await runtime.fetch(url, { method: 'GET' });
        return image.arrayBuffer;
    } catch(err: any) {
        // If previewType is fullres: check for fallback if option is enabled
        if(previewType === 'fullres' && runtime.options['fallbackToPreview'] === "true") {
            const image = await runtime.fetch(`${runtime.options['baseURL']}/api_binary/v1/image/${id}/preview/2000`, { method: 'GET' });
            return image.arrayBuffer;
        } else {
            throw new ConnectorHttpError(err.status, err.statusText);
        }
    }
}