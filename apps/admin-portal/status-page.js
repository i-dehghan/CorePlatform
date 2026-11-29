import '../../packages/web-components/service-status.js'
import { fetchServiceStatus } from './service-status-client.js'

const status = document.querySelector('wcp-service-status')
status.state = await fetchServiceStatus(location.origin)
