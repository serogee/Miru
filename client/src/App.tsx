import { Route, Routes } from 'react-router'
import { HomePage } from './pages/HomePage'
import { BlankPage } from './pages/BlankPage'

const blankRoutes = [
  '/login',
  '/register',
  '/checkin-test',
  '/mimu',
  '/about',
  '/privacy',
  '/contact',
]

export function App() {
  return (
    <Routes>
      <Route path="/" element={<HomePage />} />
      {blankRoutes.map((path) => (
        <Route key={path} path={path} element={<BlankPage />} />
      ))}
      <Route path="*" element={<BlankPage />} />
    </Routes>
  )
}
