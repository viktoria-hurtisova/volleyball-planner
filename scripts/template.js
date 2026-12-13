import writeExcelFile from 'write-excel-file/node'
import { sample } from '../src/sample.js'

const sheets = Object.entries(sample).map(([sheet, [header, ...values]]) => ({
  sheet,
  data: [
    header.map(value => ({ value, fontWeight: 'bold', color: '#FFFFFF', backgroundColor: '#15243A' })),
    ...values,
  ],
  columns: header.map(name => ({ width: /Description|notes/.test(name) ? 64 : name === 'Name' ? 32 : 22 })),
  stickyRowsCount: 1,
}))

await writeExcelFile(sheets).toFile('public/sideout-template.xlsx')
