# วิธีเผยแพร่ My Face Finder ด้วย GitHub Pages (ทำผ่านมือถือได้)

1. เข้า https://github.com แล้วสร้าง repository ใหม่ ตั้งชื่อ `my-face-finder` และเลือก Public (GitHub Pages ใช้ได้กับ Public repository ในแผนฟรี)
2. เปิด repository > Add file > Upload files แล้วอัปโหลดไฟล์และโฟลเดอร์ทั้งหมดจาก ZIP นี้ (ต้องอัปโหลด `.github/workflows/deploy.yml` ด้วย; หากมือถือซ่อนโฟลเดอร์ที่ขึ้นต้นจุด ให้สร้างโฟลเดอร์ `.github/workflows` ในหน้า GitHub แล้วสร้างไฟล์ `deploy.yml` วางเนื้อหาจากไฟล์ใน ZIP)
3. Commit ลง branch `main`
4. ไปที่ Settings > Pages > Build and deployment เลือก Source เป็น `GitHub Actions`
5. ไปที่ Settings > Secrets and variables > Actions > New repository secret
   - Name: `VITE_GOOGLE_CLIENT_ID`
   - Secret: Google OAuth Web Client ID ของคุณ
6. ไปที่ Actions รอ workflow ชื่อ Deploy My Face Finder to GitHub Pages ทำงานจนเป็นสีเขียว
7. เว็บจะอยู่ที่ `https://ชื่อผู้ใช้.github.io/my-face-finder/`

## Google OAuth ต้องตั้งค่าเพิ่ม
ใน Google Cloud Console:
- เปิด Google Drive API
- ตั้ง OAuth Client เป็น Web application
- Authorized JavaScript origins เพิ่ม `https://ชื่อผู้ใช้.github.io`
- ตั้ง OAuth consent screen และเพิ่มบัญชี Google ที่จะใช้เป็น Test user หากแอปอยู่ใน Testing
- ใช้ scope `https://www.googleapis.com/auth/drive.readonly` เท่านั้น

ข้อควรทราบ: GitHub repository แบบ Public หมายถึงซอร์สโค้ดเป็นสาธารณะ แต่ไม่ทำให้รูปใน Drive เป็นสาธารณะ และไม่ควรใส่ภาพต้นแบบหรือข้อมูลลับลง repository เด็ดขาด
