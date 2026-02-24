import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Card, CardContent } from '@/components/ui/card'

export function TestUpload() {
  const [image, setImage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const handleFileSelect = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    if (!file) return

    setError(null)
    
    try {
      // Validate file type
      if (!file.type.startsWith('image/')) {
        setError('Please select a valid image file')
        return
      }

      // Create object URL for preview
      const url = URL.createObjectURL(file)
      
      // Create image element to test loading
      const img = new Image()
      img.onload = () => {
        console.log('Image loaded successfully:', img.width, 'x', img.height)
        setImage(url)
      }
      
      img.onerror = () => {
        console.error('Failed to load image')
        setError('Failed to load image. Please check the file format.')
        URL.revokeObjectURL(url)
      }
      
      img.src = url
    } catch (err) {
      console.error('Error processing file:', err)
      setError('Error processing file: ' + (err as Error).message)
    }
  }

  return (
    <Card className="w-full max-w-md mx-auto">
      <CardContent className="p-6">
        <div className="space-y-4">
          <h2 className="text-xl font-bold">Test Image Upload</h2>
          
          <Input
            type="file"
            accept="image/*"
            onChange={handleFileSelect}
          />
          
          {error && (
            <div className="text-red-500 text-sm">{error}</div>
          )}
          
          {image && (
            <div className="space-y-2">
              <p className="text-green-500 text-sm">Image loaded successfully!</p>
              <img
                src={image}
                alt="Uploaded test image"
                className="w-full h-48 object-contain border rounded"
              />
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  )
}