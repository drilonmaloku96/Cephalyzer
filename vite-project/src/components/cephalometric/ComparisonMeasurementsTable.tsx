import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import {
  formatMeasurementValue,
  formatMeasurementDifference,
  type ComparisonMeasurement,
  type ComparisonStatus
} from '@/lib/comparison-data'

interface ComparisonMeasurementsTableProps {
  data: ComparisonMeasurement[]
}

const getStatusColor = (status: ComparisonStatus) => {
  switch (status) {
    case 'normal': return 'text-green-400'
    case 'warning': return 'text-yellow-400'
    case 'alert': return 'text-red-400'
    default: return 'text-gray-500'
  }
}

const getStatusIcon = (status: ComparisonStatus) => {
  switch (status) {
    case 'normal': return '●'
    case 'warning': return '▲'
    case 'alert': return '⬥'
    default: return '○'
  }
}

export function ComparisonMeasurementsTable({ data }: ComparisonMeasurementsTableProps) {
  const countByStatus = (key: 'ceph1Status' | 'ceph2Status', status: ComparisonStatus) =>
    data.filter(m => m[key] === status).length

  const renderChange = (change: number, increaseIsGood: boolean) => {
    if (change === 0) return <span className="text-gray-400">0</span>
    const isGood = increaseIsGood ? change > 0 : change < 0
    return (
      <span className={isGood ? 'text-green-400' : 'text-red-400'}>
        {change > 0 ? `+${change}` : change}
      </span>
    )
  }

  return (
    <Card className="bg-gray-900 border-gray-700">
      <CardHeader>
        <CardTitle className="text-white">Measurements Comparison</CardTitle>
        <p className="text-sm text-gray-400">
          Comparing measurements between the two cephalometric analyses
        </p>
      </CardHeader>
      <CardContent>
        {data.length === 0 ? (
          <p className="text-sm text-gray-400 py-4 text-center">
            No measurements could be calculated from the loaded files.
          </p>
        ) : (
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow className="border-gray-700">
                <TableHead className="text-gray-300">Measurement</TableHead>
                <TableHead className="text-gray-300 text-center">Standard</TableHead>
                <TableHead className="text-gray-300 text-center">Ceph 1</TableHead>
                <TableHead className="text-gray-300 text-center">Ceph 1 vs Std</TableHead>
                <TableHead className="text-gray-300 text-center">Ceph 2</TableHead>
                <TableHead className="text-gray-300 text-center">Ceph 2 vs Std</TableHead>
                <TableHead className="text-gray-300 text-center">Ceph 1&2 Diff.</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.map((measurement) => (
                <TableRow key={measurement.name} className="border-gray-700 hover:bg-gray-800/50">
                  <TableCell className="text-white font-medium">
                    {measurement.name}
                  </TableCell>

                  {/* Standard */}
                  <TableCell className="text-center text-gray-400">
                    {measurement.standardMean !== null && measurement.standardDeviation !== null
                      ? `${measurement.standardMean.toFixed(1)} ± ${measurement.standardDeviation.toFixed(1)}${measurement.unit}`
                      : '-'
                    }
                  </TableCell>

                  {/* Ceph 1 Value */}
                  <TableCell className="text-center">
                    <div className="flex items-center justify-center gap-2">
                      <span className={getStatusColor(measurement.ceph1Status)}>
                        {getStatusIcon(measurement.ceph1Status)}
                      </span>
                      <span className="text-gray-300">
                        {formatMeasurementValue(measurement.ceph1Value, measurement.unit)}
                      </span>
                    </div>
                  </TableCell>

                  {/* Ceph 1 vs Standard */}
                  <TableCell className="text-center">
                    <span className={getStatusColor(measurement.ceph1Status)}>
                      {measurement.ceph1Value !== null && measurement.standardMean !== null
                        ? formatMeasurementDifference(measurement.ceph1Value - measurement.standardMean, measurement.unit)
                        : '-'
                      }
                    </span>
                  </TableCell>

                  {/* Ceph 2 Value */}
                  <TableCell className="text-center">
                    <div className="flex items-center justify-center gap-2">
                      <span className={getStatusColor(measurement.ceph2Status)}>
                        {getStatusIcon(measurement.ceph2Status)}
                      </span>
                      <span className="text-gray-300">
                        {formatMeasurementValue(measurement.ceph2Value, measurement.unit)}
                      </span>
                    </div>
                  </TableCell>

                  {/* Ceph 2 vs Standard */}
                  <TableCell className="text-center">
                    <span className={getStatusColor(measurement.ceph2Status)}>
                      {measurement.ceph2Value !== null && measurement.standardMean !== null
                        ? formatMeasurementDifference(measurement.ceph2Value - measurement.standardMean, measurement.unit)
                        : '-'
                      }
                    </span>
                  </TableCell>

                  {/* Ceph 1&2 Diff. */}
                  <TableCell className="text-center">
                    <span className={measurement.difference !== null ? (
                      Math.abs(measurement.difference) > 2 ? 'text-yellow-400 font-semibold' : 'text-gray-300'
                    ) : 'text-gray-500'}>
                      {formatMeasurementDifference(measurement.difference, measurement.unit)}
                    </span>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
        )}

        {/* Legend */}
        <div className="mt-4 flex flex-wrap gap-6 text-sm">
          <div className="flex items-center gap-2">
            <span className="text-green-400">●</span>
            <span className="text-gray-400">Normal (≤1 SD)</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-yellow-400">▲</span>
            <span className="text-gray-400">Warning (1-2 SD)</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-red-400">⬥</span>
            <span className="text-gray-400">Alert ({'>'}2 SD)</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-gray-500">○</span>
            <span className="text-gray-400">No standard defined</span>
          </div>
        </div>

        {/* Status Summary */}
        <div className="mt-4">
          <h4 className="text-white font-medium text-sm mb-2">Status Summary</h4>
          <div className="flex gap-4 text-xs">
            {([
              { status: 'normal' as const, label: 'Normal', icon: '●', iconColor: 'text-green-400', increaseIsGood: true },
              { status: 'warning' as const, label: 'Warning', icon: '▲', iconColor: 'text-yellow-400', increaseIsGood: false },
              { status: 'alert' as const, label: 'Alert', icon: '⬥', iconColor: 'text-red-400', increaseIsGood: false }
            ]).map(({ status, label, icon, iconColor, increaseIsGood }) => {
              const ceph1Count = countByStatus('ceph1Status', status)
              const ceph2Count = countByStatus('ceph2Status', status)
              return (
                <div key={status} className="bg-gray-800 rounded px-2 py-1">
                  <div className={`${iconColor} flex items-center gap-1 mb-1`}>
                    <span>{icon}</span>
                    <span>{label}</span>
                  </div>
                  <div className="text-white text-center space-y-0.5">
                    <div>C1: {ceph1Count}</div>
                    <div>C2: {ceph2Count}</div>
                    <div>{renderChange(ceph2Count - ceph1Count, increaseIsGood)}</div>
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      </CardContent>
    </Card>
  )
}
