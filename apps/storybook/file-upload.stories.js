import { catalogStory, persian } from './catalog-examples/helpers.js'
import { fileUpload } from './catalog-examples/file.js'

export default {
  ...catalogStory("Slot a native file input. Selecting or dropping emits wcp-files-change. Call upload(url) to send multipart files.", fileUpload),
  title: "File/File Upload",
  component: 'wcp-file-upload',
  tags: ['autodocs'],
}

export const Default = {}
export const PersianDark = { args: persian }
