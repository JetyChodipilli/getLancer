package com.getlancer.chat;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

import com.getlancer.shared.ApiError;
import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.zip.ZipEntry;
import java.util.zip.ZipOutputStream;
import javax.imageio.ImageIO;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockMultipartFile;

class ChatFileTest {
  private ChatFile read(String name, byte[] data) {
    return ChatFile.read(new MockMultipartFile("file",name,"application/octet-stream",data));
  }

  @Test
  void acceptsProjectFormatsAndVerifiesBytesIndependentlyOfBrowserType() throws IOException {
    for (String format : new String[]{"jpeg","png"}) {
      var out = new ByteArrayOutputStream();
      ImageIO.write(new BufferedImage(20,20,BufferedImage.TYPE_INT_RGB),format,out);
      assertEquals("art."+format,read("art."+format,out.toByteArray()).name());
    }
    byte[] pdf = "%PDF-1.7\n%%EOF".getBytes(StandardCharsets.US_ASCII);
    assertEquals("quote.pdf",read("quote.pdf",pdf).name());
    assertEquals("scope.docx",read("scope.docx",doc(false)).name());
    assertThrows(ApiError.class,()->read("quote.jpg",pdf));
    assertThrows(ApiError.class,()->read("quote.pdf.exe",pdf));
    assertThrows(ApiError.class,()->read("../quote.pdf",pdf));
    assertThrows(ApiError.class,()->read("macro.docx",doc(true)));
    assertThrows(ApiError.class,()->read("empty.txt",new byte[0]));
    assertThrows(ApiError.class,()->read("huge.txt",new byte[5242881]));
  }

  private byte[] doc(boolean macro) throws IOException {
    var out = new ByteArrayOutputStream();
    try(var zip = new ZipOutputStream(out)) {
      zip.putNextEntry(new ZipEntry("[Content_Types].xml"));
      zip.putNextEntry(new ZipEntry("word/document.xml"));
      if (macro) zip.putNextEntry(new ZipEntry("word/vbaProject.bin"));
    }
    return out.toByteArray();
  }
}
