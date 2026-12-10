import { buildServer } from './http/server.js'

const port = Number(process.env['PORT'] ?? 3000)

buildServer().listen(port, () => {
  console.log(`api listening on ${port}`)
})
