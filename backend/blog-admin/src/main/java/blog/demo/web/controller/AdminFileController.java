package blog.demo.web.controller;

import jakarta.servlet.http.HttpServletResponse;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import blog.demo.common.core.ApiResponse;
import blog.demo.common.dto.FileView;
import blog.demo.system.service.FileService;

import java.io.IOException;
import java.time.LocalDate;
import java.util.List;

/** 上传文件管理：列表、打包导出、删除 */
@RestController
@RequestMapping("/api/admin/files")
@RequiredArgsConstructor
public class AdminFileController {

    private final FileService fileService;

    @GetMapping
    public ApiResponse<List<FileView>> list() {
        return ApiResponse.ok(fileService.list());
    }

    /** 直接返回 zip 文件流，不走统一 JSON 包装 */
    @GetMapping("/export")
    public void export(HttpServletResponse response) throws IOException {
        String filename = "blog-uploads-" + LocalDate.now() + ".zip";
        response.setContentType("application/zip");
        response.setCharacterEncoding("UTF-8");
        response.setHeader("Content-Disposition", "attachment; filename=\"" + filename + "\"");
        fileService.writeZip(response.getOutputStream());
    }

    @DeleteMapping("/{name}")
    public ApiResponse<Void> delete(@PathVariable String name) {
        fileService.delete(name);
        return ApiResponse.ok();
    }
}
