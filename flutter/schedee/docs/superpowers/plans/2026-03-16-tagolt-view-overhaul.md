# Tagolt View Overhaul Implementation Plan

> **For agentic workers:** REQUIRED: Use superpowers:subagent-driven-development (if subagents available) or superpowers:executing-plans to implement this plan. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Transform the tagolt (compact) view's `_ShiftBlock` to match the sum view's functionality: proper role layout, avatar slots, block drag&drop, shift drag between pages, tag badges on blocks.

**Architecture:** Convert `_ShiftBlock` from StatelessWidget to StatefulWidget. Copy drag logic patterns from `daily_breakdown_overlay.dart`. Add shift-level DragTarget to page tabs. Keep `_EventBlock` unchanged.

**Tech Stack:** Flutter, existing AppDatabase, existing drag payload classes (_BlockDrag pattern)

---

## File Structure

- **Modify:** `lib/presentation/screens/daily_breakdown_tagolt.dart` — Full rewrite of `_ShiftBlock`, minor changes to `_PageSelector`
- **Reference:** `lib/presentation/screens/daily_breakdown_overlay.dart` — Source for drag logic, avatar slots, _BlockChip, role layout

---

### Task 1: Shift box visual — border color = shift color

**Files:**
- Modify: `daily_breakdown_tagolt.dart:419-422` (borderColor), `daily_breakdown_tagolt.dart:436-442` (shift name text color)

- [ ] **Step 1:** Change `borderColor` to use `getShiftGradient(shift.colorSlot)[0]` instead of hardcoded orange
- [ ] **Step 2:** Change shift name text color to match

### Task 2: Avatar slots (sum view style)

**Files:**
- Modify: `daily_breakdown_tagolt.dart:488-558` — Replace text-based worker slot with 45×45 circle avatar

- [ ] **Step 1:** Replace worker slot with Column: lock icon (22px) + avatar circle (45×45) + worker name + column name
- [ ] **Step 2:** Avatar = gradient circle with worker icon (like overlay line 854-888)
- [ ] **Step 3:** DragTarget<String> for worker drop (already exists, improve visuals)
- [ ] **Step 4:** Tap to remove worker, long press for column editor (already exists)

### Task 3: Tag badges on skill blocks (not per column)

**Files:**
- Modify: `daily_breakdown_tagolt.dart:486-514` — Remove per-column tag badge
- Modify: `daily_breakdown_tagolt.dart:586-617` — Add tag badge on block (like _BlockChip)

- [ ] **Step 1:** Remove the tag badge Builder (lines 490-514)
- [ ] **Step 2:** Add tag badge to each skill block (20×20 circle, top-right -5 offset)

### Task 4: Role-based column layout

- [ ] **Step 1:** Group blocks by roleId within each column
- [ ] **Step 2:** Sub-column layout for overlapping blocks (copy from overlay _buildBlockWidgets)
- [ ] **Step 3:** Role strip above columns (like sum view header role strips)
- [ ] **Step 4:** Role fátyol on columns

### Task 5: Block drag & drop (LongPressDraggable)

**Files:**
- Modify: `daily_breakdown_tagolt.dart` — Convert `_ShiftBlock` to StatefulWidget

- [ ] **Step 1:** Add drag state variables (_isDraggingBlock, _activeDrag, _insertLineIndex, _highlightColIdx)
- [ ] **Step 2:** Wrap blocks in LongPressDraggable<_BlockDrag> (400ms delay)
- [ ] **Step 3:** Wrap columns in DragTarget<_BlockDrag>
- [ ] **Step 4:** Implement _canDrop() validation
- [ ] **Step 5:** Implement _snapZone() for insert line vs highlight
- [ ] **Step 6:** Implement insert line rendering
- [ ] **Step 7:** Implement _moveBlock() and _handleInsertDrop()

### Task 6: Shift drag between pages

**Files:**
- Modify: `daily_breakdown_tagolt.dart` — Shift name as LongPressDraggable, page tabs as DragTarget

- [ ] **Step 1:** Shift name label = LongPressDraggable (drag payload = shiftId/groupId)
- [ ] **Step 2:** Page tab pills = DragTarget — accept shift drag
- [ ] **Step 3:** On drop: move blockGroupId from source page to target page

### Task 7: Horizontal autoscroll during drag

- [ ] **Step 1:** Add autoscroll timer logic (copy from overlay)
- [ ] **Step 2:** Edge zone detection (40px from SingleChildScrollView edges)
- [ ] **Step 3:** ScrollController-based scrolling (not TransformationController)
