This is my submission for the Final project for CSCI3210 (Web Application Development). I used Vite instead of Create React App because according to my research, Create React App is depricated and not recommended for use.

The project can be found on my GitHub [here.](https://github.com/nathanielgreisen/nathanielgreisen.github.io/tree/main/CSCI3210/FINAL)

The project can also be viewed directly on my website [here.](https://greisen.dev/CSCI3210/FINAL/)

These are the new, 15 features I added for the final:
1. Users can use the eyedropper to select the color of any pixel on the canvas.
2. Users can choose a custom color using a color square and hue slider.
3. Users can enter a six-digit hex code to select an exact color.
4. Users can switch between the Pen and Eyedropper in the toolbar above the canvas grid. The selected tool is highlighted.
5. Users can select the Zoom tool to zoom in and out with clicks, scrolling, pinch gestures, or the keyboard.
6. Users can click a pixel with the History tool to see who changed it, when, and what color they placed. History is read-only.
7. Users can press `1` for Pen, `2` for Eyedropper, `3` for Zoom, and `4` for History.
8. Pixel War matches the main website's dark theme, Arial typography, and navigation, with a canvas and controls that adapt to smaller screens.
9. Users can open a Settings popup from the right end of the canvas toolbar.
10. Users can show or hide the canvas grid lines in Settings, and their choice is saved automatically in their browser.
11. Users can enable a Pen preview in Settings to see their selected color on the pixel under the pointer. The preview is off by default.
12. All signed-in users can place pixels back to back, including users who create accounts in the future.
13. Placement History offers All for everyone’s placements and Mine for the signed-in user’s placements. Both views can load older entries.
14. Users can search Placement History by username. Matching names appear alphabetically as they type, and selecting a name shows that user's placements.
15. The Recent colors palette shows up to 16 distinct colors from the signed-in user's latest placements. Users can click a swatch to reuse its color.

These are the original 15 features that I added for the midterm:
1. Users can create their own accounts
2. Users can reload the canvas at any time to ensure what they are seeing is fully up to date
3. Users can select up to 16 colors to draw on the canvas
4. Users have camera controls to adjust the frame around the canvas
5. Users can type the direct coordinates of where they want to place a pixel
6. Users can see the last 50 placements, and what user added them.
7. Users can refresh the user placement history
8. Users can download a .png of the current canvas
9. Visitors can view the shared canvas without creating an account
10. There is a grid on the canvas, where users can see the lines between each pixel
11. The system uses Supabase for accounts, saved pixels, and live updates, while users access the website through GitHub Pages
12. Users see a countdown showing when they can place their next pixel
13. There is a leaderboard for users to see who has placed the most pixels
14. Users can see how many empty pixels are remaining
15. Canvas moderators can rename the shared canvas
