import { useEffect, useRef } from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { distanceKm, formatDistance } from '../../lib/businesses'

/*
 * Carte OpenStreetMap (Leaflet) : les pages en pastilles, la position du membre en point bleu,
 * et un trait pointillé avec la distance entre le membre et la page choisie.
 * En mode « pick », un clic sur la carte place l’épingle de la page (formulaire de la page).
 */

const TILES = 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png'
const ATTRIBUTION = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
const DEFAULT_CENTER = [5.3484, -4.0305] // Abidjan, quand rien d’autre n’est connu.

const escape = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)

function pin(point, selected) {
  const size = selected ? 46 : 38
  const inner = point.photo
    ? `<img src="${escape(point.photo)}" alt="" style="width:100%;height:100%;object-fit:cover;border-radius:9999px" />`
    : `<span style="display:grid;place-items:center;width:100%;height:100%;font-weight:700;color:#fff">${escape(point.label.slice(0, 1).toUpperCase())}</span>`
  return L.divIcon({
    className: '',
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
    html: `<div style="width:${size}px;height:${size}px;border-radius:9999px;background:#f97316;border:3px solid ${selected ? '#2563eb' : '#fff'};box-shadow:0 4px 12px rgba(0,0,0,.35);overflow:hidden">${inner}</div>`,
  })
}

const meIcon = L.divIcon({
  className: '',
  iconSize: [20, 20],
  iconAnchor: [10, 10],
  html: '<div style="width:20px;height:20px;border-radius:9999px;background:#2563eb;border:3px solid #fff;box-shadow:0 0 0 6px rgba(37,99,235,.25)"></div>',
})

export default function BusinessMap({ points = [], me = null, selectedId = null, onSelect, onPick, className = 'h-80' }) {
  const box = useRef(null)
  const map = useRef(null)
  const layer = useRef(null)
  const fitted = useRef(false)
  const pickRef = useRef(onPick)
  const selectRef = useRef(onSelect)
  useEffect(() => {
    pickRef.current = onPick
    selectRef.current = onSelect
  })

  useEffect(() => {
    const m = L.map(box.current, { zoomControl: true, attributionControl: true }).setView(DEFAULT_CENTER, 12)
    L.tileLayer(TILES, { maxZoom: 19, attribution: ATTRIBUTION }).addTo(m)
    layer.current = L.layerGroup().addTo(m)
    m.on('click', (e) => pickRef.current?.({ lat: e.latlng.lat, lng: e.latlng.lng }))
    map.current = m
    // La carte peut naître dans un conteneur encore animé : on recalcule sa taille.
    const ro = new ResizeObserver(() => m.invalidateSize())
    ro.observe(box.current)
    return () => {
      ro.disconnect()
      m.remove()
      map.current = null
    }
  }, [])

  useEffect(() => {
    const m = map.current
    const group = layer.current
    if (!m || !group) return
    group.clearLayers()
    const placed = points.filter((p) => p.lat != null && p.lng != null)
    for (const p of placed) {
      const marker = L.marker([p.lat, p.lng], { icon: pin(p, p.id === selectedId), title: p.label, zIndexOffset: p.id === selectedId ? 1000 : 0 })
      marker.on('click', () => selectRef.current?.(p.id))
      marker.bindTooltip(escape(p.label), { direction: 'top', offset: [0, -20] })
      marker.addTo(group)
    }
    if (me) L.marker([me.lat, me.lng], { icon: meIcon, title: 'Vous êtes ici', zIndexOffset: 2000 }).bindTooltip('Vous êtes ici').addTo(group)

    const selected = placed.find((p) => p.id === selectedId)
    if (me && selected) {
      const line = L.polyline(
        [
          [me.lat, me.lng],
          [selected.lat, selected.lng],
        ],
        { color: '#2563eb', weight: 4, dashArray: '8 10', opacity: 0.9 },
      ).addTo(group)
      line
        .bindTooltip(formatDistance(distanceKm(me, selected)), { permanent: true, direction: 'center', className: 'kiff-distance' })
        .openTooltip()
      m.fitBounds(line.getBounds(), { padding: [60, 60], maxZoom: 16 })
      return
    }
    if (selected) {
      m.setView([selected.lat, selected.lng], Math.max(m.getZoom(), 15))
      return
    }
    // Premier affichage : tout ce qui est connu tient dans la carte.
    if (!fitted.current) {
      const all = [...placed.map((p) => [p.lat, p.lng]), ...(me ? [[me.lat, me.lng]] : [])]
      if (all.length === 1) m.setView(all[0], 15)
      else if (all.length > 1) m.fitBounds(all, { padding: [40, 40], maxZoom: 15 })
      if (all.length) fitted.current = true
    }
  }, [points, me, selectedId])

  return <div ref={box} className={`relative z-0 overflow-hidden rounded-2xl border border-line ${onPick ? 'cursor-crosshair' : ''} ${className}`} />
}
