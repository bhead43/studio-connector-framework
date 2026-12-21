# Releases

# 1.1.0
## Features
- [NO-TICKET] Add support for `oAuth2AuthorizationCode` browser authentication
- [NO-TICKET] Add `fallbackToPreview` runtime option; if this is enabled, `fullres` downloads will attempt to fallback to pulling the highest quality preview from Canto if the intended endpoint (`/HighJPG` or `/PNG`) fail
- [NO-TICKET] Support querying by folder/album/asset display names
    - Previously, the connector could only use direct ID references to assets when assigning values via actions. Now the behavior is more in line with GraFx Media, where file paths can be passed in as valid inputs.
- [NO-TICKET] Add `baseFolderPath` context option
    - Previously, if a user wanted to limit a variable to a specific Canto album, this needed to be done by using the direct ID reference to the Canto album. This gives users a more traditional method of limiting browsing from a specified root folder path.
## Fixes + Improvements
- [NO-TICKET] Better handle cases where incoming Canto asset has no custom metadata defined
- [NO-TICKET] Optimize `fullres` downloads; pull from `/HighJPG` endpoint instead of `/PNG` when working with JPG assets
    - When dealing with relatively large JPG assets coming from Canto, response times of the `/PNG` endpoint were often longer than our timeout policy accounts for
- [NO-TICKET] Update `highres` downloads to pull higher quality web preview, to match previews Canto uses in their own library
- [NO-TICKET] Improve error logging
- [NO-TICKET] Hide general debug information logging behind connector runtime option
