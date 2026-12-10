import { buildServer } from './http/server.js'
import { createStore } from './store/index.js'

const port = Number(process.env['PORT'] ?? 3000)
const store = await createStore(process.env['DATABASE_URL'])

buildServer({ store }).listen(port, () => {
  console.log(`api listening on ${port}`)
})
