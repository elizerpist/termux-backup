/**
 * CalendarCarousel — Vertical Scroll SAVED IMPLEMENTATION
 *
 * Replaced by pull-down-to-toggle-mode gesture (see CalendarCarousel.js).
 * To restore: re-integrate the pieces below into CalendarCarousel.js.
 *
 * ─────────────────────────────────────────────────────────────
 * 1.  SharedValues (inside CalendarCarousel function body):
 * ─────────────────────────────────────────────────────────────
 *
 *   const gestureStartScrollY = useSharedValue(0);
 *   const maxScrollSV = useSharedValue(NAV_HEIGHT + bottomInset);
 *   const isMicroSV = useSharedValue(false);
 *   isMicroSV.value = isMicro;
 *   maxScrollSV.value = isMicro ? 0 : NAV_HEIGHT + bottomInset;
 *
 * ─────────────────────────────────────────────────────────────
 * 2.  useEffect — clamp scrollY when drawer state changes:
 * ─────────────────────────────────────────────────────────────
 *
 *   useEffect(() => {
 *     if (isMicro) {
 *       if (scrollY.value < 0) {
 *         scrollY.value = withSpring(0, { damping: 35, stiffness: 300, overshootClamping: true });
 *       }
 *     } else if (!isExpanded) {
 *       const collapsedMax = -(NAV_HEIGHT + bottomInset);
 *       if (scrollY.value < collapsedMax) {
 *         scrollY.value = withSpring(collapsedMax, { damping: 35, stiffness: 300, overshootClamping: true });
 *       }
 *     }
 *   }, [isExpanded, isMicro]);
 *
 * ─────────────────────────────────────────────────────────────
 * 3.  verticalPan gesture:
 * ─────────────────────────────────────────────────────────────
 *
 *   const verticalPan = Gesture.Pan()
 *     .activeOffsetY([-15, 15])
 *     .failOffsetX([-30, 30])
 *     .onBegin(() => {
 *       if (isMicroSV.value) return;
 *       gestureStartScrollY.value = scrollY.value;
 *     })
 *     .onUpdate((e) => {
 *       if (isMicroSV.value) return;
 *       const newY = gestureStartScrollY.value + e.translationY;
 *       scrollY.value = Math.max(-maxScrollSV.value, Math.min(0, newY));
 *     })
 *     .onEnd((e) => {
 *       if (isMicroSV.value) return;
 *       const mid = -maxScrollSV.value / 2;
 *       const target = (scrollY.value < mid || e.velocityY < -400)
 *         ? -maxScrollSV.value
 *         : 0;
 *       scrollY.value = withSpring(target, {
 *         damping: 35,
 *         stiffness: 300,
 *         overshootClamping: true,
 *         velocity: e.velocityY,
 *       });
 *     });
 *
 * ─────────────────────────────────────────────────────────────
 * 4.  Combined gesture (verticalPan had priority):
 * ─────────────────────────────────────────────────────────────
 *
 *   const combinedGesture = Gesture.Exclusive(verticalPan, gesture);
 *
 * ─────────────────────────────────────────────────────────────
 * 5.  SlotView animatedStyle used scrollY for translateY:
 * ─────────────────────────────────────────────────────────────
 *
 *   const animatedStyle = useAnimatedStyle(() => ({
 *     left: slotBase.value + dragOffset.value,
 *     transform: [{ translateY: scrollY.value }],
 *   }));
 *
 *   scrollY was the calendarScrollY SharedValue passed down from App.js.
 *   scrollY.value = 0 resets appear in both forward and backward carousel
 *   spring callbacks (on month change, reset scroll to top).
 *
 * ─────────────────────────────────────────────────────────────
 * 6.  BottomCard integration:
 * ─────────────────────────────────────────────────────────────
 *
 *   BottomCard also wrote to calendarScrollY when its drag handle was
 *   pulled up. See BottomCard.js: scrollYAtDragStartSV and the
 *   calendarScrollY.value assignments in the drag gesture handlers.
 *   These are now harmless writes (calendarScrollY is no longer read
 *   for translateY), but they remain in BottomCard.js untouched.
 */
