# m_blockinfo

Модуль-библиотека описания блоков. Хранит маппинг `block_id → {name, color}` в WorldState и публикует `PALETTE_CHANGED` при изменениях.

## Зависимости
- [[WorldState]] (`blockinfo.palette`)
- [[EventBus]] (`PALETTE_CHANGED`)
- [[m_chunk_renderer]] (потребитель палитры)

## Конфигурация (c_blockinfo.json)
| Параметр | Тип | Описание |
|----------|-----|----------|
| `enabled` | bool | Включить/выключить модуль |
| `blocks` | array | Массив объектов `{id, name, color}` |

## Механика
1. При `init` парсит `settings.blocks` → `Map<id, {name, color}>` → кладёт в `worldState.set('blockinfo.palette', map)`.
2. GUI (по паттерну [[m_mooncircles]]): папка "Blocks" с кнопкой "+ Add Block" и подпапками на каждый блок (поля `id`/`name`/`color` + кнопка "✕ Remove").
3. Любое изменение → `rebuildPalette()` → `eventBus.publish('PALETTE_CHANGED')`.
4. Приоритет: если `blockinfo.palette` есть в worldState, `m_chunk_renderer` игнорирует свой `settings.palette`.

## Changelog
- **v0.0.2.3** (2026-12-25): Fix — палитра применяется по клику Apply (правки идут через `onSettingChange`→`pendingChanges`→`onSettingsChanged`), убрана перестройка меша на каждое движение ползунка. См. [[m_chunk_renderer]] (подписка `PALETTE_CHANGED`).
- **v0.0.2.2** (2026-12-25): Initial commit. Библиотека блоков с GUI и EventBus-интеграцией.