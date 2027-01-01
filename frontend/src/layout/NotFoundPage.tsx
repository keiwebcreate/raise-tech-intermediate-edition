import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Typography from '@mui/material/Typography'
import { Link as RouterLink } from 'react-router'

// S-09 エラー（ない URL を開いたとき。screen-design.md 4章）
export function NotFoundPage() {
  return (
    <Box sx={{ px: 2, py: 8, textAlign: 'center' }}>
      <Typography component="h1" variant="h6" sx={{ fontWeight: 700, mb: 3 }}>
        ページが見つかりません
      </Typography>
      <Button component={RouterLink} to="/" variant="contained">
        ホームへ戻る
      </Button>
    </Box>
  )
}
