import { html, local } from './helpers.js'
import '../../../packages/web-components/file-upload.js'
export const fileUpload = args => html`<wcp-file-upload>
  <label>${local(args,'Choose or drop text files','انتخاب یا رهاکردن فایل متنی')} <input type="file" name="files" multiple accept=".txt,text/plain"></label>
</wcp-file-upload>`
